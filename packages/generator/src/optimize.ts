import sharp from "sharp";
import { createHash } from "node:crypto";
import { mkdir, writeFile, access } from "node:fs/promises";
import path from "node:path";

const CARD_IMAGE_WIDTH = 700;
const BACKGROUND_BLUR_SIGMA = 20;
const BACKGROUND_WIDTH = 1200;
const JPEG_QUALITY = 80;

export interface OptimizedImage {
  cardImagePath: string;
  backgroundImagePath: string;
}

function hashUrl(url: string): string {
  return createHash("md5").update(url).digest("hex").slice(0, 12);
}

export async function optimizeProductImage(
  imageSource: string | Buffer,
  outputDir: string,
): Promise<OptimizedImage> {
  await mkdir(outputDir, { recursive: true });

  const imageBuffer =
    typeof imageSource === "string"
      ? await fetchImage(imageSource)
      : imageSource;

  const hash =
    typeof imageSource === "string"
      ? hashUrl(imageSource)
      : hashUrl(imageBuffer.toString("base64").slice(0, 64));

  const cardImagePath = path.join(outputDir, `card-${hash}.jpg`);
  const backgroundImagePath = path.join(outputDir, `bg-${hash}.jpg`);

  const [cardExists, bgExists] = await Promise.all([
    access(cardImagePath).then(() => true).catch(() => false),
    access(backgroundImagePath).then(() => true).catch(() => false),
  ]);

  if (!cardExists) {
    await sharp(imageBuffer)
      .resize(CARD_IMAGE_WIDTH, undefined, { fit: "inside" })
      .jpeg({ quality: JPEG_QUALITY })
      .toFile(cardImagePath);
  }

  if (!bgExists) {
    await sharp(imageBuffer)
      .resize(BACKGROUND_WIDTH, undefined, { fit: "inside" })
      .blur(BACKGROUND_BLUR_SIGMA)
      .jpeg({ quality: 60 })
      .toFile(backgroundImagePath);
  }

  return { cardImagePath, backgroundImagePath };
}

async function fetchImage(url: string): Promise<Buffer> {
  if (url.startsWith("file://") || url.startsWith("/")) {
    const { readFile } = await import("node:fs/promises");
    const filePath = url.startsWith("file://") ? url.slice(7) : url;
    return readFile(filePath);
  }

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to fetch image: ${url} (${response.status})`);
  }
  return Buffer.from(await response.arrayBuffer());
}

export async function optimizeBatch(
  images: Array<{ id: string; source: string | Buffer }>,
  outputDir: string,
  onProgress?: (completed: number, total: number) => void,
): Promise<Map<string, OptimizedImage>> {
  const results = new Map<string, OptimizedImage>();
  let completed = 0;

  const concurrency = 4;
  const chunks: Array<typeof images> = [];
  for (let i = 0; i < images.length; i += concurrency) {
    chunks.push(images.slice(i, i + concurrency));
  }

  for (const chunk of chunks) {
    const chunkResults = await Promise.all(
      chunk.map(async (img) => {
        const result = await optimizeProductImage(img.source, outputDir);
        completed++;
        onProgress?.(completed, images.length);
        return { id: img.id, result };
      }),
    );
    for (const { id, result } of chunkResults) {
      results.set(id, result);
    }
  }

  return results;
}
