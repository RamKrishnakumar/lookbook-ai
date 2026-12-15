export { extractFromJsonLd, extractFromOpenGraph, extractGenericProducts, normalizeProduct } from "./extract";
export type { ExtractedProduct, PlatformAdapter, CrawlResult } from "./extract";
export { shopifyAdapter, tryShopifyJsonApi } from "./platforms/shopify";
export { woocommerceAdapter } from "./platforms/woocommerce";
export { crawlProducts } from "./crawl";
export type { CrawlOptions } from "./crawl";
export { aiExtractProducts } from "./ai-extract";
export { validateUrl } from "./ssrf-guard";
