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

    // Wait for all images to load (with 10s timeout per image)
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
      pageCount: pageCount || Math.ceil(products.length / 2) + 2,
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

  // Cover page
  if (brand?.name) {
    pages.push(`
    <div class="page cover-page" style="background: ${theme.background};">
      <div class="cover-content">
        <h1 class="cover-brand" style="color: ${theme.primary};">${brand.name}</h1>
        <div class="cover-divider" style="background: ${theme.accent};"></div>
        <p class="cover-subtitle" style="color: ${theme.secondary};">Product Lookbook</p>
        <p class="cover-year" style="color: ${theme.accent};">${new Date().getFullYear()}</p>
      </div>
    </div>`);
  }

  // Product pages (2 per page)
  for (let i = 0; i < products.length; i += 2) {
    const pageProducts = products.slice(i, i + 2);
    const pageHtml = pageProducts
      .map((product) => {
        const optimized = images?.get(product.id);
        const cardImage = optimized
          ? `file://${optimized.cardImagePath}`
          : product.imageUrl;
        const bgImage = optimized
          ? `file://${optimized.backgroundImagePath}`
          : product.imageUrl;

        const isGlass = theme.cardBackground === "glass";
        const cardClass = isGlass ? "product-card glass" : "product-card";
        const cardStyle = isGlass ? "" : `background-color: ${theme.cardBackground};`;
        const glassBg = isGlass
          ? `<div class="glass-bg" style="background-image: url('${bgImage}');"></div><div class="glass-overlay"></div>`
          : "";

        return `
        <div class="product-section" style="background-image: url('${bgImage}');">
          <div class="${cardClass}" style="${cardStyle}">
            ${glassBg}
            <h2 class="product-name" style="color: ${theme.text};">${product.name}</h2>
            <p class="product-description" style="color: ${theme.secondary};">${product.description}</p>
            <p class="product-price" style="color: ${theme.primary};">${formatPrice(product.price, product.currency)}</p>
            ${product.collection ? `<p class="product-collection" style="color: ${theme.accent};">${product.collection}</p>` : ""}
          </div>
          <div class="product-image-frame">
            <img src="${cardImage}" alt="${product.name}" class="product-image" />
          </div>
        </div>`;
      })
      .join("\n");

    pages.push(`<div class="page">${pageHtml}</div>`);
  }

  // Closing page
  if (brand?.name) {
    const contactLines: string[] = [];
    if (brand.websiteUrl) contactLines.push(`<a href="${brand.websiteUrl}" style="color: ${theme.accent};">${brand.websiteUrl}</a>`);
    if (brand.contactEmail) contactLines.push(`<span style="color: ${theme.secondary};">${brand.contactEmail}</span>`);
    if (brand.contactPhone) contactLines.push(`<span style="color: ${theme.secondary};">${brand.contactPhone}</span>`);

    pages.push(`
    <div class="page closing-page" style="background: ${theme.background};">
      <div class="closing-content">
        <p class="closing-thanks" style="color: ${theme.primary};">Thank You</p>
        <div class="cover-divider" style="background: ${theme.accent};"></div>
        <h2 class="closing-brand" style="color: ${theme.text};">${brand.name}</h2>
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
    .replace("{{BRAND_HEADER}}", "")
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
