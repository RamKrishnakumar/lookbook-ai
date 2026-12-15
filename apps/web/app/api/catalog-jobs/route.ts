import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { schema } from "@lookbook-ai/db";
import { eq } from "drizzle-orm";

const MAX_URLS_PER_JOB = 20;

interface UrlEntry {
  url: string;
  categoryLabel?: string;
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const { projectId, urls } = body as { projectId: string; urls: UrlEntry[] };

  if (!projectId) {
    return NextResponse.json({ error: "projectId required" }, { status: 400 });
  }

  if (!Array.isArray(urls) || urls.length === 0) {
    return NextResponse.json({ error: "At least one URL required" }, { status: 400 });
  }

  if (urls.length > MAX_URLS_PER_JOB) {
    return NextResponse.json({ error: `Maximum ${MAX_URLS_PER_JOB} URLs per job` }, { status: 400 });
  }

  // Validate project ownership
  const [project] = await db
    .select()
    .from(schema.projects)
    .where(eq(schema.projects.id, projectId));

  if (!project || project.userId !== user.id) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  // Validate URLs
  for (const entry of urls) {
    try {
      const parsed = new URL(entry.url);
      if (!["http:", "https:"].includes(parsed.protocol)) {
        return NextResponse.json({ error: `Invalid protocol: ${entry.url}` }, { status: 400 });
      }
    } catch {
      return NextResponse.json({ error: `Invalid URL: ${entry.url}` }, { status: 400 });
    }
  }

  // Create catalog job
  const [job] = await db
    .insert(schema.catalogJobs)
    .values({
      projectId,
      userId: user.id,
      status: "pending",
      totalUrls: urls.length,
    })
    .returning();

  // Create per-URL entries
  const urlRows = await db
    .insert(schema.catalogJobUrls)
    .values(
      urls.map((entry) => ({
        jobId: job.id,
        url: entry.url.trim(),
        categoryLabel: entry.categoryLabel?.trim() || null,
      })),
    )
    .returning();

  // Run crawl inline (worker mode available in production via BullMQ)
  runInlineCrawl(job.id, projectId, urlRows).catch((e) =>
    console.error("[catalog-jobs] inline crawl error:", e),
  );

  return NextResponse.json({
    jobId: job.id,
    status: "crawling",
    totalUrls: urls.length,
    urls: urlRows,
  });
}

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const projectId = searchParams.get("projectId");

  if (!projectId) {
    return NextResponse.json({ error: "projectId required" }, { status: 400 });
  }

  const jobs = await db
    .select()
    .from(schema.catalogJobs)
    .where(eq(schema.catalogJobs.projectId, projectId))
    .orderBy(schema.catalogJobs.createdAt);

  return NextResponse.json(jobs);
}

async function runInlineCrawl(
  jobId: string,
  projectId: string,
  urlRows: Array<{ id: string; url: string; categoryLabel: string | null }>,
) {
  const { crawlProducts } = await import("@lookbook-ai/crawler");

  await db
    .update(schema.catalogJobs)
    .set({ status: "crawling", startedAt: new Date() })
    .where(eq(schema.catalogJobs.id, jobId));

  let completedUrls = 0;
  let failedUrls = 0;
  let totalProducts = 0;

  for (const urlRow of urlRows) {
    try {
      await db
        .update(schema.catalogJobUrls)
        .set({ status: "crawling", startedAt: new Date() })
        .where(eq(schema.catalogJobUrls.id, urlRow.id));

      const crawlPromise = crawlProducts({
        url: urlRow.url,
        timeout: 30000,
        maxProducts: 50,
        geminiApiKey: process.env.GOOGLE_GEMINI_API_KEY,
      });
      const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("Crawl timed out after 60s")), 60000),
      );
      const result = await Promise.race([crawlPromise, timeoutPromise]);

      // Insert products with dedup
      for (let i = 0; i < result.products.length; i++) {
        const p = result.products[i];
        const dedupKey = (p.name.toLowerCase().trim().replace(/\s+/g, "-") +
          (p.price != null ? `-${p.price}` : "")).substring(0, 500);

        try {
          await db.insert(schema.catalogProducts).values({
            jobId,
            jobUrlId: urlRow.id,
            dedupKey,
            name: p.name,
            price: p.price != null ? Math.round(p.price) : null,
            currency: p.currency || "INR",
            description: p.description || "",
            imageUrl: p.imageUrl || null,
            productUrl: p.productUrl || null,
            category: urlRow.categoryLabel || p.category || null,
            collection: p.collection || null,
            sortOrder: totalProducts + i,
          });
        } catch {
          // Dedup conflict — skip
        }
      }

      await db
        .update(schema.catalogJobUrls)
        .set({
          status: "completed",
          productsFound: result.products.length,
          extractionMethod: result.source,
          completedAt: new Date(),
        })
        .where(eq(schema.catalogJobUrls.id, urlRow.id));

      completedUrls++;
      totalProducts += result.products.length;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Crawl failed";
      await db
        .update(schema.catalogJobUrls)
        .set({
          status: "failed",
          errorMessage: message,
          completedAt: new Date(),
        })
        .where(eq(schema.catalogJobUrls.id, urlRow.id));
      failedUrls++;
    }
  }

  // Finalize — copy to products table
  const catalogProds = await db
    .select()
    .from(schema.catalogProducts)
    .where(eq(schema.catalogProducts.jobId, jobId))
    .orderBy(schema.catalogProducts.sortOrder);

  if (catalogProds.length > 0) {
    await db.delete(schema.products).where(eq(schema.products.projectId, projectId));
    await db.insert(schema.products).values(
      catalogProds.map((p, i) => ({
        projectId,
        name: p.name,
        price: p.price ?? 0,
        currency: p.currency || "INR",
        description: p.description || "",
        imageUrl: p.imageUrl || "",
        productUrl: p.productUrl || null,
        sku: p.sku,
        category: p.category,
        collection: p.collection,
        sortOrder: i,
      })),
    );
  }

  await db
    .update(schema.catalogJobs)
    .set({
      status: failedUrls === urlRows.length ? "failed" : "completed",
      completedUrls,
      failedUrls,
      totalProducts: catalogProds.length,
      completedAt: new Date(),
    })
    .where(eq(schema.catalogJobs.id, jobId));
}
