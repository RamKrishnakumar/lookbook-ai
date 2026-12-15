import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { schema } from "@lookbook-ai/db";
import { eq } from "drizzle-orm";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;

  const [job] = await db
    .select()
    .from(schema.catalogJobs)
    .where(eq(schema.catalogJobs.id, id));

  if (!job || job.userId !== user.id) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const urls = await db
    .select()
    .from(schema.catalogJobUrls)
    .where(eq(schema.catalogJobUrls.jobId, id))
    .orderBy(schema.catalogJobUrls.createdAt);

  const products = await db
    .select()
    .from(schema.catalogProducts)
    .where(eq(schema.catalogProducts.jobId, id))
    .orderBy(schema.catalogProducts.sortOrder);

  return NextResponse.json({
    ...job,
    urls,
    products,
  });
}
