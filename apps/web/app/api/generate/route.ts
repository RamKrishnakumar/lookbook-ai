import { NextResponse } from "next/server";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { projectId, products, templateId, format, orientation, theme } = body;

    if (!products || !Array.isArray(products) || products.length === 0) {
      return NextResponse.json(
        { error: "At least one product is required" },
        { status: 400 },
      );
    }

    if (products.length > 5) {
      return NextResponse.json(
        { error: "Free tier limited to 5 products" },
        { status: 403 },
      );
    }

    const jobId = crypto.randomUUID();

    // In production, enqueue via BullMQ:
    // const queue = getGenerationQueue();
    // await queue.add("generate", { projectId, ... }, { jobId });
    // For now, return mock job ID

    return NextResponse.json({ jobId, status: "queued" });
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
}
