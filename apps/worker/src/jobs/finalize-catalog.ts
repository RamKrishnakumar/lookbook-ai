import type { Job } from "bullmq";
import { eq, sql } from "drizzle-orm";
import { createDb } from "@lookbook-ai/db";
import { schema } from "@lookbook-ai/db";

const db = createDb(process.env.DATABASE_URL!);

export interface FinalizeCatalogJobData {
  catalogJobId: string;
  projectId: string;
}

export async function processFinalizeCatalog(
  job: Job<FinalizeCatalogJobData>,
): Promise<void> {
  const { catalogJobId, projectId } = job.data;

  try {
    // Count products extracted for this job
    const countResult = await db.execute(sql`
      SELECT COUNT(*)::int AS count FROM catalog_products WHERE job_id = ${catalogJobId}
    `);
    const totalProducts = (countResult[0] as Record<string, number>)?.count ?? 0;

    if (totalProducts === 0) {
      await db
        .update(schema.catalogJobs)
        .set({
          status: "failed",
          totalProducts: 0,
          errorMessage: "No products extracted from any URL",
          completedAt: new Date(),
        })
        .where(eq(schema.catalogJobs.id, catalogJobId));
      return;
    }

    // Fetch catalog products
    const catalogProducts = await db
      .select()
      .from(schema.catalogProducts)
      .where(eq(schema.catalogProducts.jobId, catalogJobId))
      .orderBy(schema.catalogProducts.sortOrder);

    // Replace existing products in the project
    await db
      .delete(schema.products)
      .where(eq(schema.products.projectId, projectId));

    // Insert catalog products into the project's products table
    if (catalogProducts.length > 0) {
      await db.insert(schema.products).values(
        catalogProducts.map((cp, index) => ({
          projectId,
          name: cp.name,
          price: cp.price ?? 0,
          currency: cp.currency || "INR",
          description: cp.description || "",
          imageUrl: cp.imageUrl || "",
          productUrl: cp.productUrl ?? null,
          sku: cp.sku ?? null,
          category: cp.category ?? null,
          collection: cp.collection ?? null,
          sortOrder: index,
        })),
      );
    }

    // Mark job completed
    await db
      .update(schema.catalogJobs)
      .set({
        status: "completed",
        totalProducts,
        completedAt: new Date(),
      })
      .where(eq(schema.catalogJobs.id, catalogJobId));

    console.log(
      `[finalize] Job ${catalogJobId}: ${totalProducts} products synced to project ${projectId}`,
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Finalize failed";
    console.error(`[finalize] ${catalogJobId} failed:`, message);

    await db
      .update(schema.catalogJobs)
      .set({
        status: "failed",
        errorMessage: message,
        completedAt: new Date(),
      })
      .where(eq(schema.catalogJobs.id, catalogJobId));
  }
}
