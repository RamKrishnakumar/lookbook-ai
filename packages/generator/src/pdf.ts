import puppeteer from "puppeteer";
import type { Product, ThemeColors, Orientation } from "@lookbook-ai/types";
import type { OptimizedImage } from "./optimize";

export interface BrandInfo {
  name: string;
  websiteUrl?: string;
  contactEmail?: string;
  contactPhone?: string;
}

export interface PdfGenerationOptions {
  products: Product[];
  images?: Map<string, OptimizedImage>;
  theme: ThemeColors;
  orientation: Orientation;
  templateHtml: string;
  watermark: boolean;
  brand?: BrandInfo;
}

export interface PdfResult {
  buffer: Buffer;
  pageCount: number;
}

export async function generatePdf(
  options: PdfGenerationOptions,
): Promise<PdfResult> {
  const { products, images, theme, orientation, templateHtml, watermark, brand } =
    options;

  const html = buildFullHtml(products, images, theme, orientation, templateHtml, watermark, brand);

  const browser = await puppeteer.launch({
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox", "--allow-file-access-from-files"],
  });

  try {
    const page = await browser.newPage();

    await page.setContent(html, { waitUntil: "domcontentloaded" });

    await page.evaluate(`
      Promise.all(
        Array.from(document.querySelectorAll("img")).map(function(img) {
          if (img.complete) return Promise.resolve();
          return new Promise(function(resolve) {
            img.onload = resolve;
            img.onerror = resolve;
            setTimeout(resolve, 10000);
          });
        })
      )
    `);

    const isLandscape = orientation === "landscape";

    const pdfBuffer = await page.pdf({
      format: "A4",
      landscape: isLandscape,
      printBackground: true,
      preferCSSPageSize: true,
      margin: { top: 0, right: 0, bottom: 0, left: 0 },
    });

    const pageCount = await page.evaluate(
      `document.querySelectorAll(".page").length`,
    ) as number;

    return {
      buffer: Buffer.from(pdfBuffer),
      pageCount: pageCount || products.length + 2,
    };
  } finally {
    await browser.close();
  }
}

function formatPrice(price: number, currency: string): string {
  const symbols: Record<string, string> = {
    USD: "$",
    EUR: "€",
    GBP: "£",
    INR: "₹",
    JPY: "¥",
    CAD: "C$",
    AUD: "A$",
  };
  const symbol = symbols[currency] || currency + " ";
  return `${symbol}${price.toLocaleString("en-US", { minimumFractionDigits: price % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 })}`;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildFullHtml(
  products: Product[],
  images: Map<string, OptimizedImage> | undefined,
  theme: ThemeColors,
  orientation: Orientation,
  templateHtml: string,
  watermark: boolean,
  brand?: BrandInfo,
): string {
  const isLandscape = orientation === "landscape";
  const pageWidth = isLandscape ? "297mm" : "210mm";
  const pageHeight = isLandscape ? "210mm" : "297mm";
  const pages: string[] = [];
  const isGlass = theme.cardBackground === "glass";
  const brandName = brand?.name || "";

  // Cover page
  if (brandName) {
    pages.push(`
    <div class="page cover-page" style="background: ${theme.background};">
      <div class="cover-content">
        <h1 class="cover-brand" style="color: ${theme.primary};">${escapeHtml(brandName)}</h1>
        <div class="cover-divider" style="background: ${theme.accent};"></div>
        <p class="cover-subtitle" style="color: ${theme.secondary};">Product Lookbook</p>
        <p class="cover-year" style="color: ${theme.accent};">${new Date().getFullYear()}</p>
      </div>
    </div>`);
  }

  // One product per page
  products.forEach((product, index) => {
    const optimized = images?.get(product.id);
    const cardImage = optimized
      ? `file://${optimized.cardImagePath}`
      : product.imageUrl;
    const bgImage = optimized
      ? `file://${optimized.backgroundImagePath}`
      : product.imageUrl;

    const infoClass = isGlass ? "product-info glass" : "product-info";
    const infoStyle = isGlass ? "" : `background-color: ${theme.cardBackground};`;

    const glassBgHtml = isGlass
      ? `<div class="glass-bg" style="background-image: url('${bgImage}');"></div><div class="glass-overlay"></div>`
      : "";

    const collectionHtml = product.collection
      ? `<p class="product-collection" style="color: ${theme.accent};">${escapeHtml(product.collection)}</p>`
      : "";

    const headerHtml = brandName
      ? `<div class="page-header" style="background: ${theme.background};">
          <span class="page-header-brand" style="color: ${theme.text};">${escapeHtml(brandName)}</span>
          <span class="page-header-label" style="color: ${theme.text};">Collection</span>
        </div>`
      : "";

    const badgeHtml = product.collection
      ? `<div class="product-image-badge"><span>${escapeHtml(product.collection.split("|")[0].trim())}</span></div>`
      : "";

    const pageNum = String(index + 1).padStart(2, "0");

    pages.push(`
    <div class="page product-page" style="background: ${theme.background};">
      ${headerHtml}
      <div class="product-body">
        <div class="${infoClass}" style="${infoStyle}">
          ${glassBgHtml}
          <div class="info-inner">
            <span class="product-number" style="color: ${theme.text};">${pageNum}</span>
            ${collectionHtml}
            <h2 class="product-name" style="color: ${theme.text};">${escapeHtml(product.name)}</h2>
            <div class="product-divider"></div>
            <p class="product-description" style="color: ${theme.secondary};">${escapeHtml(product.description)}</p>
            <div class="product-price-row">
              <p class="product-price-label" style="color: ${theme.secondary};">Price</p>
              <p class="product-price" style="color: ${theme.primary};">${formatPrice(product.price, product.currency)}</p>
            </div>
          </div>
        </div>
        <div class="product-image-panel">
          ${badgeHtml}
          <img src="${cardImage}" alt="${escapeHtml(product.name)}" />
        </div>
      </div>
    </div>`);
  });

  // Closing page
  if (brandName) {
    const contactLines: string[] = [];
    if (brand?.websiteUrl) contactLines.push(`<a href="${brand.websiteUrl}" style="color: ${theme.accent};">${brand.websiteUrl}</a>`);
    if (brand?.contactEmail) contactLines.push(`<span style="color: ${theme.secondary};">${brand.contactEmail}</span>`);
    if (brand?.contactPhone) contactLines.push(`<span style="color: ${theme.secondary};">${brand.contactPhone}</span>`);

    pages.push(`
    <div class="page closing-page" style="background: ${theme.background};">
      <div class="closing-content">
        <p class="closing-thanks" style="color: ${theme.primary};">Thank You</p>
        <div class="cover-divider" style="background: ${theme.accent};"></div>
        <h2 class="closing-brand" style="color: ${theme.text};">${escapeHtml(brandName)}</h2>
        ${contactLines.length > 0 ? `<div class="closing-contact">${contactLines.join("<br/>")}</div>` : ""}
      </div>
    </div>`);
  }

  const watermarkHtml = watermark
    ? `<div class="watermark">Created with LookbookAI</div>`
    : "";

  return templateHtml
    .replace("{{PAGES}}", pages.join("\n"))
    .replace("{{WATERMARK}}", watermarkHtml)
    .replace("{{ORIENTATION}}", orientation)
    .replace("{{PAGE_WIDTH}}", pageWidth)
    .replace("{{PAGE_HEIGHT}}", pageHeight)
    .replace("{{PRIMARY_COLOR}}", theme.primary)
    .replace("{{SECONDARY_COLOR}}", theme.secondary)
    .replace("{{ACCENT_COLOR}}", theme.accent)
    .replace("{{BACKGROUND_COLOR}}", theme.background)
    .replace("{{TEXT_COLOR}}", theme.text)
    .replace("{{CARD_BACKGROUND}}", theme.cardBackground);
}
