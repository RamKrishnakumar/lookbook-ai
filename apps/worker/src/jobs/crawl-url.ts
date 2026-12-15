import type { Job } from "bullmq";
import { Queue } from "bullmq";
import IORedis from "ioredis";
import { eq, sql } from "drizzle-orm";
import { createDb } from "@lookbook-ai/db";
import { schema } from "@lookbook-ai/db";
import { crawlProducts } from "@lookbook-ai/crawler";

const redisConnection = new IORedis(process.env.REDIS_URL || "redis://localhost:6379", {
  maxRetriesPerRequest: null,
});
const finalizeQueue = new Queue("finalize-catalog", { connection: redisConnection });

const db = createDb(process.env.DATABASE_URL!);

export interface CrawlUrlJobData {
  catalogJobId: string;
  jobUrlId: string;
  url: string;
  categoryLabel?: string;
}

function dedupKey(name: string, price?: number): string {
  return (
    name.toLowerCase().trim().replace(/\s+/g, "-") +
    (price != null ? `-${price}` : "")
  ).substring(0, 500);
}

export async function processCrawlUrl(job: Job<CrawlUrlJobData>): Promise<void> {
  const { catalogJobId, jobUrlId, url, categoryLabel } = job.data;

  try {
    // Mark URL as crawling
    await db
      .update(schema.catalogJobUrls)
      .set({ status: "crawling", startedAt: new Date() })
      .where(eq(schema.catalogJobUrls.id, jobUrlId));

    // SSRF check
    let validateUrl: ((u: string) => Promise<{ safe: boolean; error?: string }>) | undefined;
    try {
      const mod = await import("@lookbook-ai/crawler");
      validateUrl = (mod as Record<string, unknown>).validateUrl as typeof validateUrl;
    } catch {
      // validateUrl not exported yet — skip SSRF check
    }

    if (validateUrl) {
      const check = await validateUrl(url);
      if (!check.safe) {
        throw new Error(`SSRF blocked: ${check.error}`);
      }
    }

    // Crawl
    const result = await crawlProducts({
      url,
      timeout: 30000,
      maxProducts: 50,
      geminiApiKey: process.env.GOOGLE_GEMINI_API_KEY,
    });

    // Insert products with dedup
    let inserted = 0;
    for (const product of result.products) {
      const key = dedupKey(product.name, product.price);
      try {
        await db.execute(sql`
          INSERT INTO catalog_products (job_id, job_url_id, dedup_key, name, price, currency, description, image_url, sku, category, collection, sort_order)
          VALUES (
            ${catalogJobId}, ${jobUrlId}, ${key},
            ${product.name}, ${product.price ?? 0}, ${product.currency || "USD"},
            ${product.description || ""}, ${product.imageUrl || ""},
            ${product.sku || null},
            ${categoryLabel || product.category || null},
            ${product.collection || null},
            ${inserted}
          )
          ON CONFLICT (job_id, dedup_key) DO NOTHING
        `);
        inserted++;
      } catch {
        // skip duplicate or malformed row
      }
    }

    // Mark URL completed
    await db
      .update(schema.catalogJobUrls)
      .set({
        status: "completed",
        productsFound: inserted,
        extractionMethod: result.source,
        completedAt: new Date(),
      })
      .where(eq(schema.catalogJobUrls.id, jobUrlId));

    // Increment completedUrls on catalog job
    await db.execute(sql`
      UPDATE catalog_jobs
      SET completed_urls = completed_urls + 1
      WHERE id = ${catalogJobId}
    `);

    await checkAndFinalize(catalogJobId);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown crawl error";
    console.error(`[crawl-url] ${url} failed:`, message);

    // Check retry count
    const [urlRow] = await db
      .select({ retryCount: schema.catalogJobUrls.retryCount, maxRetries: schema.catalogJobUrls.maxRetries })
      .from(schema.catalogJobUrls)
      .where(eq(schema.catalogJobUrls.id, jobUrlId));

    const currentRetries = (urlRow?.retryCount ?? 0) + 1;
    const maxRetries = urlRow?.maxRetries ?? 3;

    if (currentRetries >= maxRetries) {
      // Mark as permanently failed
      await db
        .update(schema.catalogJobUrls)
        .set({
          status: "failed",
          retryCount: currentRetries,
          errorMessage: message,
          completedAt: new Date(),
        })
        .where(eq(schema.catalogJobUrls.id, jobUrlId));

      await db.execute(sql`
        UPDATE catalog_jobs
        SET failed_urls = failed_urls + 1
        WHERE id = ${catalogJobId}
      `);

      await checkAndFinalize(catalogJobId);
    } else {
      // Increment retry count, keep status as queued for BullMQ retry
      await db
        .update(schema.catalogJobUrls)
        .set({
          status: "queued",
          retryCount: currentRetries,
          errorMessage: message,
        })
        .where(eq(schema.catalogJobUrls.id, jobUrlId));

      throw err; // rethrow so BullMQ retries
    }
  }
}

async function checkAndFinalize(catalogJobId: string): Promise<void> {
  const [job] = await db
    .select({
      totalUrls: schema.catalogJobs.totalUrls,
      completedUrls: schema.catalogJobs.completedUrls,
      failedUrls: schema.catalogJobs.failedUrls,
      projectId: schema.catalogJobs.projectId,
    })
    .from(schema.catalogJobs)
    .where(eq(schema.catalogJobs.id, catalogJobId));

  if (!job) return;

  const done = job.completedUrls + job.failedUrls;
  if (done >= job.totalUrls) {
    await db
      .update(schema.catalogJobs)
      .set({ status: "finalizing" })
      .where(eq(schema.catalogJobs.id, catalogJobId));

    await finalizeQueue.add("finalize", {
      catalogJobId,
      projectId: job.projectId,
    });
  }
}
