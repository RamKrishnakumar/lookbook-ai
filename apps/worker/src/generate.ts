import type { Job } from "bullmq";
import type { GenerationRequest, Product } from "@lookbook-ai/types";
import { generatePdf, optimizeBatch } from "@lookbook-ai/generator";
import { loadTemplate } from "@lookbook-ai/templates";
import { createDb, schema } from "@lookbook-ai/db";
import { eq } from "drizzle-orm";
import { writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import os from "node:os";

const OUTPUT_DIR = process.env.OUTPUT_DIR || path.join(os.tmpdir(), "lookbook-ai");

export async function processGenerationJob(
  job: Job<GenerationRequest>,
): Promise<void> {
  const { projectId, userId, templateId, format, orientation, theme, watermark } =
    job.data;

  const db = createDb(process.env.DATABASE_URL!);

  await db
    .update(schema.generations)
    .set({ status: "processing", startedAt: new Date() })
    .where(eq(schema.generations.id, job.id!));

  await job.updateProgress(10);

  const dbProducts = await db
    .select()
    .from(schema.products)
    .where(eq(schema.products.projectId, projectId));

  const products: Product[] = dbProducts.map((p) => ({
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
    .where(eq(schema.generations.id, job.id!));

  await job.updateProgress(20);

  const imageDir = path.join(OUTPUT_DIR, "images", projectId);
  const images = await optimizeBatch(
    products.map((p) => ({ id: p.id, source: p.imageUrl })),
    imageDir,
    (completed, total) => {
      const progress = 20 + Math.round((completed / total) * 40);
      job.updateProgress(progress);
    },
  );

  await db
    .update(schema.generations)
    .set({ status: "rendering", progress: 60 })
    .where(eq(schema.generations.id, job.id!));

  await job.updateProgress(60);

  if (format === "pdf") {
    const templateHtml = await loadTemplate(templateId);

    const result = await generatePdf({
      products,
      images,
      theme,
      orientation,
      templateHtml,
      watermark,
    });

    const outputDir = path.join(OUTPUT_DIR, "output", projectId);
    await mkdir(outputDir, { recursive: true });
    const outputPath = path.join(outputDir, `lookbook-${job.id}.pdf`);
    await writeFile(outputPath, result.buffer);

    await job.updateProgress(100);

    await db
      .update(schema.generations)
      .set({
        status: "completed",
        progress: 100,
        outputUrl: outputPath,
        fileSize: result.buffer.length,
        pageCount: result.pageCount,
        completedAt: new Date(),
      })
      .where(eq(schema.generations.id, job.id!));
  } else {
    throw new Error(`Format "${format}" not yet implemented`);
  }
}
