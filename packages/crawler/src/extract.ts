import * as cheerio from "cheerio";
import type { Product } from "@lookbook-ai/types";

export interface ExtractedProduct {
  name: string;
  price?: number;
  currency?: string;
  description?: string;
  imageUrl?: string;
  productUrl?: string;
  sku?: string;
  category?: string;
  collection?: string;
}

export interface CrawlResult {
  products: ExtractedProduct[];
  source: "json-ld" | "platform" | "og-meta" | "generic";
  url: string;
  pageTitle?: string;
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
      processJsonLdNode(data, products);
    } catch {
      // skip malformed JSON-LD
    }
  }

  return products;
}

function processJsonLdNode(data: unknown, products: ExtractedProduct[]): void {
  if (!data || typeof data !== "object") return;

  if (Array.isArray(data)) {
    for (const item of data) {
      processJsonLdNode(item, products);
    }
    return;
  }

  const obj = data as Record<string, unknown>;

  // Handle @graph containers
  if (obj["@graph"] && Array.isArray(obj["@graph"])) {
    for (const item of obj["@graph"]) {
      processJsonLdNode(item, products);
    }
    return;
  }

  if (obj["@type"] === "Product" || obj["@type"] === "IndividualProduct") {
    const offers = obj.offers as Record<string, unknown> | undefined;
    let price: number | undefined;
    let currency: string | undefined;

    if (offers) {
      if (Array.isArray(offers)) {
        const first = offers[0] as Record<string, unknown> | undefined;
        price = first?.price ? parseFloat(String(first.price)) : undefined;
        currency = first?.priceCurrency ? String(first.priceCurrency) : undefined;
      } else {
        price = offers.price ? parseFloat(String(offers.price)) : undefined;
        currency = offers.priceCurrency ? String(offers.priceCurrency) : undefined;
      }
    }

    const imageVal = obj.image;
    let imageUrl: string | undefined;
    if (typeof imageVal === "string") {
      imageUrl = imageVal;
    } else if (Array.isArray(imageVal) && imageVal.length > 0) {
      imageUrl = typeof imageVal[0] === "string" ? imageVal[0] : (imageVal[0] as Record<string, unknown>)?.url as string;
    } else if (imageVal && typeof imageVal === "object") {
      imageUrl = (imageVal as Record<string, unknown>).url as string;
    }

    products.push({
      name: String(obj.name || ""),
      description: obj.description ? String(obj.description) : undefined,
      imageUrl,
      sku: obj.sku ? String(obj.sku) : undefined,
      price,
      currency,
      category: obj.category ? String(obj.category) : undefined,
    });
  }

  // Handle ItemList containing products
  if (obj["@type"] === "ItemList" && Array.isArray(obj.itemListElement)) {
    for (const element of obj.itemListElement) {
      const item = (element as Record<string, unknown>).item;
      if (item) processJsonLdNode(item, products);
    }
  }
}

export function extractFromOpenGraph(html: string): ExtractedProduct | null {
  const $ = cheerio.load(html);
  const ogType = $('meta[property="og:type"]').attr("content");

  if (ogType !== "product" && ogType !== "og:product") return null;

  const name = $('meta[property="og:title"]').attr("content");
  if (!name) return null;

  return {
    name,
    description: $('meta[property="og:description"]').attr("content") || undefined,
    imageUrl: $('meta[property="og:image"]').attr("content") || undefined,
    price: parseFloat($('meta[property="product:price:amount"], meta[property="og:price:amount"]').attr("content") || "") || undefined,
    currency: $('meta[property="product:price:currency"], meta[property="og:price:currency"]').attr("content") || undefined,
  };
}

export function extractGenericProducts(html: string, baseUrl: string): ExtractedProduct[] {
  const $ = cheerio.load(html);
  const products: ExtractedProduct[] = [];
  const seen = new Set<string>();

  const cardSelectors = [
    ".product-card",
    ".product-item",
    ".product",
    '[data-product]',
    '[data-product-id]',
    ".wc-block-grid__product",
    ".grid-product",
    ".collection-product",
    ".product-grid-item",
    ".product-tile",
    ".product-block",
    ".card-product",
    '[itemtype*="schema.org/Product"]',
    ".shopify-product",
  ];

  const container = $(cardSelectors.join(", "));

  container.each((_i, el) => {
    const card = $(el);

    const name =
      card.find("h2, h3, h4, .product-title, .product-name, .product__title, [data-product-name]").first().text().trim() ||
      card.find("a[title]").first().attr("title")?.trim();

    if (!name || seen.has(name)) return;
    seen.add(name);

    let imageUrl =
      card.find("img").first().attr("src") ||
      card.find("img").first().attr("data-src") ||
      card.find("img").first().attr("data-lazy-src") ||
      card.find('[style*="background-image"]').first().css("background-image")?.replace(/url\(['"]?|['"]?\)/g, "");

    if (imageUrl && !imageUrl.startsWith("http")) {
      try {
        imageUrl = new URL(imageUrl, baseUrl).href;
      } catch { /* skip */ }
    }

    const priceText =
      card.find(".price, .product-price, .product__price, [data-product-price], .woocommerce-Price-amount, .money").first().text().trim();
    const priceMatch = priceText.match(/[\d,]+\.?\d*/);
    const price = priceMatch ? parseFloat(priceMatch[0].replace(/,/g, "")) : undefined;

    const currencyMatch = priceText.match(/[$€£₹¥]/);
    const currencyMap: Record<string, string> = { "$": "USD", "€": "EUR", "£": "GBP", "₹": "INR", "¥": "JPY" };
    const currency = currencyMatch ? currencyMap[currencyMatch[0]] : undefined;

    const description = card.find(".product-description, .product__description, p").first().text().trim() || undefined;

    if (name && (imageUrl || price)) {
      products.push({ name, price, currency, description, imageUrl });
    }
  });

  return products;
}

export function normalizeProduct(
  extracted: ExtractedProduct,
  _projectId: string,
  _index: number,
): Omit<Product, "id"> {
  return {
    name: extracted.name || "Untitled Product",
    price: extracted.price ?? 0,
    currency: extracted.currency || "USD",
    description: extracted.description || "",
    imageUrl: extracted.imageUrl || "",
    sku: extracted.sku,
    category: extracted.category,
    collection: extracted.collection,
  };
}
