import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { schema } from "@lookbook-ai/db";
import { eq, and, sql } from "drizzle-orm";
import { readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { TIER_LIMITS } from "@lookbook-ai/types";
import type { SubscriptionTier } from "@lookbook-ai/types";

const OUTPUT_DIR = join(tmpdir(), "lookbook-ai-outputs");

const MIME_TYPES: Record<string, string> = {
  pdf: "application/pdf",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const url = new URL(request.url);
  const isDownload = url.searchParams.get("download") === "true";

  const [generation] = await db
    .select()
    .from(schema.generations)
    .where(
      and(eq(schema.generations.id, id), eq(schema.generations.userId, user.id)),
    );

  if (!generation || generation.status !== "completed") {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const ext = generation.format === "pptx" ? "pptx" : "pdf";
  const filePath = join(OUTPUT_DIR, `${id}.${ext}`);

  try {
    await stat(filePath);
  } catch {
    return NextResponse.json({ error: "File not found. Regenerate." }, { status: 404 });
  }

  if (isDownload) {
    const tierLimits = TIER_LIMITS[user.tier as SubscriptionTier];
    const limit = tierLimits.downloadsPerMonth;

    if (limit !== Infinity) {
      const resetAt = user.downloadsResetAt ? new Date(user.downloadsResetAt) : new Date(0);
      const now = new Date();

      if (now.getTime() - resetAt.getTime() > THIRTY_DAYS_MS) {
        await db
          .update(schema.users)
          .set({ downloadsUsed: 0, downloadsResetAt: now })
          .where(eq(schema.users.id, user.id));
        user.downloadsUsed = 0;
      }

      if (user.downloadsUsed >= limit) {
        return NextResponse.json(
          {
            error: `Download limit reached (${limit}/month). Upgrade your plan for more downloads.`,
            downloadsUsed: user.downloadsUsed,
            downloadsLimit: limit,
          },
          { status: 403 },
        );
      }

      await db
        .update(schema.users)
        .set({ downloadsUsed: sql`${schema.users.downloadsUsed} + 1` })
        .where(eq(schema.users.id, user.id));
    }
  }

  const buffer = await readFile(filePath);
  const mime = MIME_TYPES[ext] || "application/octet-stream";
  const disposition = isDownload ? "attachment" : "inline";

  return new NextResponse(buffer, {
    status: 200,
    headers: {
      "Content-Type": mime,
      "Content-Length": String(buffer.length),
      "Content-Disposition": `${disposition}; filename="lookbook.${ext}"`,
      "Cache-Control": "private, max-age=3600",
    },
  });
}
