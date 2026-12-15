import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { schema } from "@lookbook-ai/db";
import { eq, and } from "drizzle-orm";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id: projectId } = await params;

  const [project] = await db
    .select()
    .from(schema.projects)
    .where(
      and(eq(schema.projects.id, projectId), eq(schema.projects.userId, user.id)),
    );

  if (!project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  const body = await request.json();
  const { products } = body;

  if (!Array.isArray(products) || products.length === 0) {
    return NextResponse.json({ error: "Products array required" }, { status: 400 });
  }

  const tierLimit =
    user.tier === "free" ? 30 : user.tier === "starter" ? 100 : user.tier === "pro" ? 500 : Infinity;

  if (products.length > tierLimit) {
    return NextResponse.json(
      { error: `${user.tier} tier limited to ${tierLimit} products` },
      { status: 403 },
    );
  }

  await db.delete(schema.products).where(eq(schema.products.projectId, projectId));

  const inserted = await db
    .insert(schema.products)
    .values(
      products.map((p: Record<string, unknown>, index: number) => ({
        projectId,
        name: String(p.name || ""),
        price: typeof p.price === "number" ? Math.round(p.price) : Math.round(parseFloat(String(p.price || "0"))),
        currency: String(p.currency || project.currency || "INR"),
        description: String(p.description || ""),
        imageUrl: String(p.imageUrl || ""),
        productUrl: p.productUrl ? String(p.productUrl) : null,
        sku: p.sku ? String(p.sku) : null,
        category: p.category ? String(p.category) : null,
        collection: p.collection ? String(p.collection) : null,
        sortOrder: index,
      })),
    )
    .returning();

  return NextResponse.json(inserted);
}
