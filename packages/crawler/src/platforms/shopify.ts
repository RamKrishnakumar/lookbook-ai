import type { PlatformAdapter, ExtractedProduct } from "../extract.js";

export const shopifyAdapter: PlatformAdapter = {
  name: "shopify",

  detect(html: string, url: string): boolean {
    return (
      html.includes("Shopify.theme") ||
      html.includes("cdn.shopify.com") ||
      url.includes(".myshopify.com")
    );
  },

  extract(html: string, _url: string): ExtractedProduct[] {
    const products: ExtractedProduct[] = [];

    const metaRegex =
      /<meta[^>]*property="og:(?:title|description|image|price:amount|price:currency)"[^>]*content="([^"]*)"[^>]*>/gi;
    const meta: Record<string, string> = {};
    let match;

    while ((match = metaRegex.exec(html)) !== null) {
      const property = match[0].match(/property="og:([^"]*)"/)?.[1];
      if (property) {
        meta[property] = match[1];
      }
    }

    if (meta["title"]) {
      products.push({
        name: meta["title"],
        description: meta["description"],
        imageUrl: meta["image"],
        price: meta["price:amount"]
          ? parseFloat(meta["price:amount"])
          : undefined,
        currency: meta["price:currency"] || "USD",
      });
    }

    return products;
  },
};
