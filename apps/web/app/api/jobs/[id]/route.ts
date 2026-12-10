import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { schema } from "@lookbook-ai/db";
import { eq, and } from "drizzle-orm";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;

  const [generation] = await db
    .select()
    .from(schema.generations)
    .where(
      and(eq(schema.generations.id, id), eq(schema.generations.userId, user.id)),
    );

  if (!generation) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  return NextResponse.json({
    id: generation.id,
    status: generation.status,
    progress: generation.progress,
    outputUrl: generation.outputUrl,
    fileSize: generation.fileSize,
    pageCount: generation.pageCount,
    errorMessage: generation.errorMessage,
  });
}
