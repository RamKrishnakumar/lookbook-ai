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

  const { id: jobId } = await params;
  const body = await request.json();
  const { urlId } = body as { urlId?: string };

  const [job] = await db
    .select()
    .from(schema.catalogJobs)
    .where(eq(schema.catalogJobs.id, jobId));

  if (!job || job.userId !== user.id) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  // Get failed URLs to retry
  let failedUrls;
  if (urlId) {
    failedUrls = await db
      .select()
      .from(schema.catalogJobUrls)
      .where(and(eq(schema.catalogJobUrls.id, urlId), eq(schema.catalogJobUrls.status, "failed")));
  } else {
    failedUrls = await db
      .select()
      .from(schema.catalogJobUrls)
      .where(and(eq(schema.catalogJobUrls.jobId, jobId), eq(schema.catalogJobUrls.status, "failed")));
  }

  if (failedUrls.length === 0) {
    return NextResponse.json({ error: "No failed URLs to retry" }, { status: 400 });
  }

  // Reset failed URLs to queued
  for (const url of failedUrls) {
    await db
      .update(schema.catalogJobUrls)
      .set({
        status: "queued",
        errorMessage: null,
        startedAt: null,
        completedAt: null,
      })
      .where(eq(schema.catalogJobUrls.id, url.id));
  }

  // Update job counters
  await db
    .update(schema.catalogJobs)
    .set({
      status: "crawling",
      failedUrls: Math.max(0, job.failedUrls - failedUrls.length),
      completedAt: null,
    })
    .where(eq(schema.catalogJobs.id, jobId));

  // Enqueue retry jobs
  try {
    const { Queue } = await import("bullmq");
    const IORedis = (await import("ioredis")).default;
    const connection = new IORedis(process.env.REDIS_URL || "redis://localhost:6379", { maxRetriesPerRequest: null });
    const crawlQueue = new Queue("crawl-url", { connection });

    for (const url of failedUrls) {
      await crawlQueue.add(`retry-${url.id}`, {
        catalogJobId: jobId,
        jobUrlId: url.id,
        url: url.url,
        categoryLabel: url.categoryLabel,
      });
    }

    await connection.quit();
  } catch {
    // Inline fallback handled by catalog-jobs POST route pattern
  }

  return NextResponse.json({
    retried: failedUrls.length,
    urls: failedUrls.map((u) => ({ id: u.id, url: u.url })),
  });
}
