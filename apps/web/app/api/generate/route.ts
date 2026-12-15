import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { schema } from "@lookbook-ai/db";
import { eq, and } from "drizzle-orm";
import { writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";

const OUTPUT_DIR = join(tmpdir(), "lookbook-ai-outputs");

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const { projectId, templateId, format, orientation, theme, showPrice = true, showCta = true } = body;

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

  const [generation] = await db
    .insert(schema.generations)
    .values({
      projectId,
      userId: user.id,
      format: format || "pdf",
      status: "pending",
      watermark: user.tier === "free",
    })
    .returning();

  if (theme) {
    await db
      .update(schema.projects)
      .set({
        templateId: templateId || "editorial",
        orientation: orientation || "portrait",
        theme,
      })
      .where(eq(schema.projects.id, projectId));
  }

  generateInline(generation.id, projectId, user.id, project, {
    templateId: templateId || "editorial",
    format: format || "pdf",
    orientation: orientation || project.orientation || "portrait",
    theme,
    watermark: user.tier === "free",
    showPrice,
    showCta,
  }).catch((err) => {
    console.error(`[generate] inline generation failed:`, err);
  });

  return NextResponse.json({ jobId: generation.id, status: "pending" });
}

async function generateInline(
  generationId: string,
  projectId: string,
  _userId: string,
  project: {
    brandName: string | null;
    websiteUrl: string | null;
    contactEmail: string | null;
    contactPhone: string | null;
    currency: string;
  },
  opts: {
    templateId: string;
    format: string;
    orientation: string;
    theme: Record<string, string>;
    watermark: boolean;
    showPrice: boolean;
    showCta: boolean;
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

    const products = dbProducts.map((p) => ({
      id: p.id,
      name: p.name,
      price: p.price,
      currency: p.currency || project.currency,
      description: p.description,
      imageUrl: p.imageUrl,
      productUrl: p.productUrl ?? undefined,
      sku: p.sku ?? undefined,
      category: p.category ?? undefined,
      collection: p.collection ?? undefined,
    }));

    await db
      .update(schema.generations)
      .set({ status: "rendering", progress: 50 })
      .where(eq(schema.generations.id, generationId));

    const brandInfo = project.brandName
      ? {
          name: project.brandName,
          websiteUrl: project.websiteUrl ?? undefined,
          contactEmail: project.contactEmail ?? undefined,
          contactPhone: project.contactPhone ?? undefined,
        }
      : undefined;

    let buffer: Buffer;
    let fileSize: number;
    let pageCount: number;
    const ext = opts.format === "pptx" ? "pptx" : "pdf";

    if (opts.format === "pptx") {
      const { generatePptx } = await import("@lookbook-ai/generator");
      const result = await generatePptx({
        products,
        theme: opts.theme as unknown as import("@lookbook-ai/types").ThemeColors,
        watermark: opts.watermark,
        showPrice: opts.showPrice,
        showCta: opts.showCta,
        catalogUrl: project.websiteUrl ?? undefined,
        brand: brandInfo,
      });
      buffer = result.buffer;
      fileSize = result.buffer.length;
      pageCount = result.slideCount;
    } else {
      const { generatePdf } = await import("@lookbook-ai/generator");
      const { loadTemplate } = await import("@lookbook-ai/templates");
      const templateHtml = await loadTemplate(opts.templateId);
      const result = await generatePdf({
        products,
        theme: opts.theme as unknown as import("@lookbook-ai/types").ThemeColors,
        orientation: opts.orientation as "portrait" | "landscape",
        templateId: opts.templateId,
        templateHtml,
        watermark: opts.watermark,
        showPrice: opts.showPrice,
        showCta: opts.showCta,
        catalogUrl: project.websiteUrl ?? undefined,
        brand: brandInfo,
      });
      buffer = result.buffer;
      fileSize = result.buffer.length;
      pageCount = result.pageCount;
    }

    await mkdir(OUTPUT_DIR, { recursive: true });
    const filePath = join(OUTPUT_DIR, `${generationId}.${ext}`);
    await writeFile(filePath, buffer);

    const outputUrl = `/api/jobs/${generationId}/file`;

    await db
      .update(schema.generations)
      .set({
        status: "completed",
        progress: 100,
        outputUrl,
        fileSize,
        pageCount,
        completedAt: new Date(),
      })
      .where(eq(schema.generations.id, generationId));

    console.log(`[generate] ${generationId}: ${pageCount} pages, ${(fileSize / 1024 / 1024).toFixed(1)}MB, saved to ${filePath}`);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    console.error(`[generate] error:`, err);
    await db
      .update(schema.generations)
      .set({ status: "failed", errorMessage: message })
      .where(eq(schema.generations.id, generationId));
  }
}
