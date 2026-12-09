import { NextResponse } from "next/server";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  // In production, check BullMQ job status and DB generation record
  // For now, return mock completed status
  return NextResponse.json({
    id,
    status: "completed",
    progress: 100,
    outputUrl: null,
  });
}
