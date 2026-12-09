import puppeteer from "puppeteer";
import type { Product, ThemeColors, Orientation } from "@lookbook-ai/types";
import type { OptimizedImage } from "./optimize.js";

export interface PdfGenerationOptions {
  products: Product[];
  images: Map<string, OptimizedImage>;
  theme: ThemeColors;
  orientation: Orientation;
  templateHtml: string;
  watermark: boolean;
  brandName?: string;
}

export interface PdfResult {
  buffer: Buffer;
  pageCount: number;
}

export async function generatePdf(
  options: PdfGenerationOptions,
): Promise<PdfResult> {
  const { products, images, theme, orientation, templateHtml, watermark, brandName } =
    options;

  const html = buildFullHtml(products, images, theme, templateHtml, watermark, brandName);

  const browser = await puppeteer.launch({
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  });

  try {
    const page = await browser.newPage();

    await page.setContent(html, { waitUntil: "load" });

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
      pageCount: pageCount || Math.ceil(products.length / 2),
    };
  } finally {
    await browser.close();
  }
}

function buildFullHtml(
  products: Product[],
  images: Map<string, OptimizedImage>,
  theme: ThemeColors,
  templateHtml: string,
  watermark: boolean,
  brandName?: string,
): string {
  const pages: string[] = [];

  for (let i = 0; i < products.length; i += 2) {
    const pageProducts = products.slice(i, i + 2);
    const pageHtml = pageProducts
      .map((product) => {
        const optimized = images.get(product.id);
        const cardImage = optimized
          ? `file://${optimized.cardImagePath}`
          : product.imageUrl;
        const bgImage = optimized
          ? `file://${optimized.backgroundImagePath}`
          : product.imageUrl;

        return `
        <div class="product-section" style="background-image: url('${bgImage}');">
          <div class="product-card" style="background-color: ${theme.cardBackground};">
            <h2 class="product-name" style="color: ${theme.text};">${product.name}</h2>
            <p class="product-description" style="color: ${theme.secondary};">${product.description}</p>
            <p class="product-price" style="color: ${theme.primary};">${product.currency} ${(product.price / 100).toFixed(2)}</p>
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

  const watermarkHtml = watermark
    ? `<div class="watermark">Created with LookbookAI</div>`
    : "";

  const brandHeader = brandName
    ? `<div class="brand-header" style="color: ${theme.primary};">${brandName}</div>`
    : "";

  return templateHtml
    .replace("{{PAGES}}", pages.join("\n"))
    .replace("{{WATERMARK}}", watermarkHtml)
    .replace("{{BRAND_HEADER}}", brandHeader)
    .replace("{{PRIMARY_COLOR}}", theme.primary)
    .replace("{{SECONDARY_COLOR}}", theme.secondary)
    .replace("{{ACCENT_COLOR}}", theme.accent)
    .replace("{{BACKGROUND_COLOR}}", theme.background)
    .replace("{{TEXT_COLOR}}", theme.text)
    .replace("{{CARD_BACKGROUND}}", theme.cardBackground);
}
