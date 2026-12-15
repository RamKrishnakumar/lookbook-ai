import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const { url } = body;

  if (!url || typeof url !== "string") {
    return NextResponse.json({ error: "URL required" }, { status: 400 });
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(url);
    if (!["http:", "https:"].includes(parsedUrl.protocol)) {
      return NextResponse.json({ error: "Only HTTP/HTTPS URLs supported" }, { status: 400 });
    }
  } catch {
    return NextResponse.json({ error: "Invalid URL" }, { status: 400 });
  }

  try {
    const { crawlProducts } = await import("@lookbook-ai/crawler");

    const result = await crawlProducts({
      url: parsedUrl.href,
      timeout: 45000,
      maxProducts: 100,
      geminiApiKey: process.env.GOOGLE_GEMINI_API_KEY,
    });

    if (result.products.length === 0) {
      return NextResponse.json(
        {
          error: "No products found on this page. Try a catalog or collection page.",
          url: result.url,
          pageTitle: result.pageTitle,
        },
        { status: 404 },
      );
    }

    return NextResponse.json({
      products: result.products,
      source: result.source,
      url: result.url,
      pageTitle: result.pageTitle,
      count: result.products.length,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Crawl failed";
    console.error("[crawl] error:", err);

    if (message.includes("net::ERR_") || message.includes("Navigation timeout")) {
      return NextResponse.json(
        { error: "Could not reach this URL. Check if it is accessible." },
        { status: 502 },
      );
    }

    return NextResponse.json({ error: message }, { status: 500 });
  }
}
