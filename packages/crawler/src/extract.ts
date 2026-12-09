import type { Product } from "@lookbook-ai/types";

export interface ExtractedProduct {
  name: string;
  price?: number;
  currency?: string;
  description?: string;
  imageUrl?: string;
  sku?: string;
}

export interface PlatformAdapter {
  name: string;
  detect(html: string, url: string): boolean;
  extract(html: string, url: string): ExtractedProduct[];
}

export function extractFromJsonLd(html: string): ExtractedProduct[] {
  const products: ExtractedProduct[] = [];
  const ldJsonRegex =
    /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match;

  while ((match = ldJsonRegex.exec(html)) !== null) {
    try {
      const data = JSON.parse(match[1]);
      const items = Array.isArray(data) ? data : [data];

      for (const item of items) {
        if (item["@type"] === "Product") {
          products.push({
            name: item.name,
            description: item.description,
            imageUrl: Array.isArray(item.image)
              ? item.image[0]
              : item.image,
            sku: item.sku,
            price: item.offers?.price
              ? parseFloat(item.offers.price)
              : undefined,
            currency: item.offers?.priceCurrency,
          });
        }
      }
    } catch {
      // skip malformed JSON-LD
    }
  }

  return products;
}

export function normalizeProduct(
  extracted: ExtractedProduct,
  projectId: string,
  index: number,
): Omit<Product, "id"> {
  return {
    name: extracted.name || `Product ${index + 1}`,
    price: Math.round((extracted.price ?? 0) * 100),
    currency: extracted.currency || "USD",
    description: extracted.description || "",
    imageUrl: extracted.imageUrl || "",
    sku: extracted.sku,
  };
}
