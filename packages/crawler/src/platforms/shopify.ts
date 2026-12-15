import * as cheerio from "cheerio";
import type { PlatformAdapter, ExtractedProduct } from "../extract";

export const shopifyAdapter: PlatformAdapter = {
  name: "shopify",

  detect(html: string, url: string): boolean {
    return (
      html.includes("Shopify.theme") ||
      html.includes("cdn.shopify.com") ||
      url.includes(".myshopify.com") ||
      html.includes("shopify-section") ||
      html.includes("/cdn/shop/")
    );
  },

  extract(html: string, _url: string): ExtractedProduct[] {
    const products: ExtractedProduct[] = [];
    const $ = cheerio.load(html);

    // Try Shopify's embedded JSON product data in script tags
    const scripts = $("script").toArray();
    for (const script of scripts) {
      const text = $(script).html() || "";

      const productJsonMatch = text.match(/var\s+meta\s*=\s*(\{[\s\S]*?\});/);
      if (productJsonMatch) {
        try {
          const meta = JSON.parse(productJsonMatch[1]);
          if (meta.product) {
            products.push({
              name: meta.product.title || meta.product.name,
              price: meta.product.price ? meta.product.price / 100 : undefined,
              currency: meta.product.currency || "USD",
              description: meta.product.description,
              imageUrl: meta.product.featured_image,
              sku: meta.product.sku,
            });
          }
        } catch { /* skip */ }
      }

      const collectionMatch = text.match(/products:\s*(\[[\s\S]*?\])\s*[,}]/);
      if (collectionMatch && products.length === 0) {
        try {
          const items = JSON.parse(collectionMatch[1]);
          for (const item of items) {
            products.push({
              name: item.title || item.name,
              price: item.price ? item.price / 100 : undefined,
              currency: "USD",
              description: item.body_html?.replace(/<[^>]*>/g, "").trim(),
              imageUrl: item.featured_image || item.images?.[0],
              sku: item.variants?.[0]?.sku,
            });
          }
        } catch { /* skip */ }
      }
    }

    // Fallback: extract from product cards in DOM
    if (products.length === 0) {
      $(`.product-card, .grid__item, .collection-product-card,
        [class*="product-card"], [class*="ProductCard"], [class*="product_card"],
        [class*="product-item"], [class*="ProductItem"],
        [data-product-card], [data-product]`).each((_i, el) => {
        const card = $(el);
        const name = card.find(`[class*="title"], [class*="name"], h2, h3, h4,
          [class*="Title"], [class*="Name"]`).first().text().trim();
        if (!name) return;

        let imageUrl = card.find("img").first().attr("src") ||
          card.find("img").first().attr("data-src") ||
          card.find("img").first().attr("data-srcset")?.split(" ")[0];
        if (imageUrl && imageUrl.startsWith("//")) imageUrl = "https:" + imageUrl;

        const priceText = card.find(`[class*="price"], [class*="Price"], .money`).first().text().trim();
        const priceMatch = priceText.match(/[\d,]+\.?\d*/);

        products.push({
          name,
          price: priceMatch ? parseFloat(priceMatch[0].replace(/,/g, "")) : undefined,
          imageUrl,
        });
      });
    }

    // Fallback: OG meta for single product page
    if (products.length === 0) {
      const ogTitle = $('meta[property="og:title"]').attr("content");
      const ogImage = $('meta[property="og:image"]').attr("content");
      const ogDesc = $('meta[property="og:description"]').attr("content");
      const priceAmount = $('meta[property="og:price:amount"]').attr("content");
      const priceCurrency = $('meta[property="og:price:currency"]').attr("content");

      if (ogTitle) {
        products.push({
          name: ogTitle,
          description: ogDesc || undefined,
          imageUrl: ogImage || undefined,
          price: priceAmount ? parseFloat(priceAmount) : undefined,
          currency: priceCurrency || "USD",
        });
      }
    }

    return products;
  },
};

/**
 * Try Shopify JSON API to fetch products directly.
 * Works for collection pages like /collections/{handle} or /{handle}
 */
export async function tryShopifyJsonApi(
  url: string,
  page: { goto: (url: string, opts: Record<string, unknown>) => Promise<unknown>; content: () => Promise<string> },
): Promise<ExtractedProduct[]> {
  const parsed = new URL(url);
  const pathParts = parsed.pathname.split("/").filter(Boolean);

  // Build possible collection API URLs
  const apiUrls: string[] = [];

  // If URL is like /collections/{handle} or /collections/{handle}/products
  const collIdx = pathParts.indexOf("collections");
  if (collIdx >= 0 && pathParts[collIdx + 1]) {
    apiUrls.push(`${parsed.origin}/collections/${pathParts[collIdx + 1]}/products.json?limit=250`);
  }

  // If URL is like /{handle} (could be a collection page)
  if (pathParts.length >= 1) {
    const lastPart = pathParts[pathParts.length - 1];
    if (lastPart !== "products.json") {
      apiUrls.push(`${parsed.origin}/collections/${lastPart}/products.json?limit=250`);
    }
  }

  // Also try all products
  apiUrls.push(`${parsed.origin}/products.json?limit=250`);

  for (const apiUrl of apiUrls) {
    try {
      await page.goto(apiUrl, { waitUntil: "networkidle2", timeout: 15000 });
      const content = await page.content();

      // Extract JSON from page (Puppeteer wraps it in HTML)
      const jsonMatch = content.match(/\{[\s\S]*"products"[\s\S]*\}/);
      if (!jsonMatch) continue;

      const data = JSON.parse(jsonMatch[0]);
      if (!data.products || !Array.isArray(data.products)) continue;

      const products: ExtractedProduct[] = data.products.map((p: Record<string, unknown>) => {
        const variants = p.variants as Array<Record<string, unknown>> | undefined;
        const images = p.images as Array<Record<string, unknown>> | undefined;
        const price = variants?.[0]?.price ? parseFloat(String(variants[0].price)) : undefined;
        const imageUrl = images?.[0]?.src ? String(images[0].src) : (p.image as Record<string, unknown>)?.src ? String((p.image as Record<string, unknown>).src) : undefined;

        return {
          name: String(p.title || ""),
          price,
          currency: "INR",
          description: p.body_html ? String(p.body_html).replace(/<[^>]*>/g, "").trim().substring(0, 500) : undefined,
          imageUrl,
          sku: variants?.[0]?.sku ? String(variants[0].sku) : undefined,
          category: p.product_type ? String(p.product_type) : undefined,
        };
      });

      if (products.length > 0) return products;
    } catch {
      // API not available, try next
    }
  }

  return [];
}
