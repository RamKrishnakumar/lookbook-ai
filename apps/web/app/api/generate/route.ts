import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { schema } from "@lookbook-ai/db";
import { eq, and } from "drizzle-orm";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const { projectId, templateId, format, orientation, theme, watermark } = body;

  if (!projectId) {
    return NextResponse.json({ error: "projectId required" }, { status: 400 });
  }

  const [project] = await db
    .select()
    .from(schema.projects)
    .where(
      and(eq(schema.projects.id, projectId), eq(schema.projects.userId, user.id)),
    );

  if (!project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  if (user.generationsUsed >= user.generationsLimit) {
    return NextResponse.json(
      { error: "Generation limit reached for this month" },
      { status: 403 },
    );
  }

  const [generation] = await db
    .insert(schema.generations)
    .values({
      projectId,
      userId: user.id,
      format: format || "pdf",
      status: "pending",
      watermark: user.tier === "free" ? true : (watermark ?? false),
    })
    .returning();

  await db
    .update(schema.projects)
    .set({
      templateId: templateId || "editorial",
      orientation: orientation || "portrait",
      theme: theme || {},
    })
    .where(eq(schema.projects.id, projectId));

  // For MVP: generate inline instead of queuing to worker
  // This runs synchronously — fine for <5 products
  generateInline(generation.id, projectId, user.id, {
    templateId: templateId || "editorial",
    format: format || "pdf",
    orientation: orientation || "portrait",
    theme,
    watermark: user.tier === "free",
  }).catch((err) => {
    console.error(`[generate] inline generation failed:`, err);
  });

  return NextResponse.json({ jobId: generation.id, status: "pending" });
}

async function generateInline(
  generationId: string,
  projectId: string,
  userId: string,
  opts: {
    templateId: string;
    format: string;
    orientation: string;
    theme: Record<string, string>;
    watermark: boolean;
  },
) {
  try {
    await db
      .update(schema.generations)
      .set({ status: "processing", startedAt: new Date() })
      .where(eq(schema.generations.id, generationId));

    const dbProducts = await db
      .select()
      .from(schema.products)
      .where(eq(schema.products.projectId, projectId))
      .orderBy(schema.products.sortOrder);

    if (dbProducts.length === 0) {
      throw new Error("No products in project");
    }

    const { generatePdf, optimizeBatch } = await import("@lookbook-ai/generator");
    const { loadTemplate } = await import("@lookbook-ai/templates");

    const products = dbProducts.map((p) => ({
      id: p.id,
      name: p.name,
      price: p.price,
      currency: p.currency,
      description: p.description,
      imageUrl: p.imageUrl,
      sku: p.sku ?? undefined,
      category: p.category ?? undefined,
      collection: p.collection ?? undefined,
    }));

    await db
      .update(schema.generations)
      .set({ status: "optimizing-images", progress: 20 })
      .where(eq(schema.generations.id, generationId));

    const { mkdtemp } = await import("node:fs/promises");
    const { tmpdir } = await import("node:os");
    const path = await import("node:path");
    const imageDir = await mkdtemp(path.join(tmpdir(), "lookbook-images-"));

    const images = await optimizeBatch(
      products.map((p) => ({ id: p.id, source: p.imageUrl })),
      imageDir,
    );

    await db
      .update(schema.generations)
      .set({ status: "rendering", progress: 60 })
      .where(eq(schema.generations.id, generationId));

    const templateHtml = await loadTemplate(opts.templateId);

    const result = await generatePdf({
      products,
      images,
      theme: opts.theme as unknown as import("@lookbook-ai/types").ThemeColors,
      orientation: opts.orientation as "portrait" | "landscape",
      templateHtml,
      watermark: opts.watermark,
    });

    // For MVP, store as base64 data URL (no R2 upload yet)
    const outputUrl = `data:application/pdf;base64,${result.buffer.toString("base64")}`;

    await db
      .update(schema.generations)
      .set({
        status: "completed",
        progress: 100,
        outputUrl,
        fileSize: result.buffer.length,
        pageCount: result.pageCount,
        completedAt: new Date(),
      })
      .where(eq(schema.generations.id, generationId));

    const [currentUser] = await db
      .select()
      .from(schema.users)
      .where(eq(schema.users.id, userId));
    if (currentUser) {
      await db
        .update(schema.users)
        .set({ generationsUsed: currentUser.generationsUsed + 1 })
        .where(eq(schema.users.id, userId));
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    await db
      .update(schema.generations)
      .set({ status: "failed", errorMessage: message })
      .where(eq(schema.generations.id, generationId));
  }
}
