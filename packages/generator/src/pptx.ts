import PptxGenJS from "pptxgenjs";
import type { Product, ThemeColors } from "@lookbook-ai/types";
import type { BrandInfo } from "./pdf";

export interface PptxGenerationOptions {
  products: Product[];
  theme: ThemeColors;
  watermark: boolean;
  brand?: BrandInfo;
  showPrice?: boolean;
  showCta?: boolean;
  catalogUrl?: string;
}

export interface PptxResult {
  buffer: Buffer;
  slideCount: number;
}

function hexColor(hex: string): string {
  return hex.replace("#", "");
}

function formatPrice(price: number, currency: string): string {
  if (!price || price <= 0) return "";
  const symbols: Record<string, string> = {
    USD: "$", EUR: "€", GBP: "£", INR: "₹", JPY: "¥", CAD: "C$", AUD: "A$",
  };
  const symbol = symbols[currency] || currency + " ";
  return `${symbol}${price.toLocaleString("en-US", { minimumFractionDigits: price % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 })}`;
}

async function fetchImageBase64(url: string): Promise<string | null> {
  if (!url || url === "") return null;
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36" },
    });
    clearTimeout(timeout);
    if (!response.ok) return null;
    const buffer = Buffer.from(await response.arrayBuffer());
    const contentType = response.headers.get("content-type") || "image/jpeg";
    const mime = contentType.split(";")[0].trim();
    return `image/${mime.split("/")[1] || "jpeg"};base64,${buffer.toString("base64")}`;
  } catch {
    return null;
  }
}

export async function generatePptx(
  options: PptxGenerationOptions,
): Promise<PptxResult> {
  const { products, theme, watermark, brand, showPrice = true, showCta = true, catalogUrl } = options;

  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_16x9";
  pptx.author = "LookbookAI";
  pptx.title = brand?.name ? `${brand.name} Lookbook` : "Product Lookbook";

  const bg = hexColor(theme.background);
  const textColor = hexColor(theme.text);
  const primaryColor = hexColor(theme.primary);
  const secondaryColor = hexColor(theme.secondary);
  const accentColor = hexColor(theme.accent);

  // Cover slide
  if (brand?.name) {
    const cover = pptx.addSlide();
    cover.background = { color: bg };
    cover.addText(brand.name, {
      x: 0, y: 2.0, w: "100%", h: 1.2,
      fontSize: 44, fontFace: "Georgia", color: primaryColor,
      bold: true, align: "center",
    });
    cover.addShape(pptx.ShapeType.line, {
      x: 3.8, y: 3.3, w: 2.4, h: 0,
      line: { color: accentColor, width: 1 },
    });
    cover.addText("PRODUCT LOOKBOOK", {
      x: 0, y: 3.5, w: "100%", h: 0.4,
      fontSize: 12, fontFace: "Arial", color: secondaryColor,
      align: "center", charSpacing: 4,
    });
    cover.addText(String(new Date().getFullYear()), {
      x: 0, y: 3.9, w: "100%", h: 0.4,
      fontSize: 12, fontFace: "Arial", color: accentColor,
      align: "center", charSpacing: 2,
    });
  }

  // Product slides — 1 product per slide, landscape split layout
  for (let i = 0; i < products.length; i++) {
    const product = products[i];
    const slide = pptx.addSlide();
    slide.background = { color: bg };
    const pageNum = String(i + 1).padStart(2, "0");

    // Header bar
    if (brand?.name) {
      slide.addText(brand.name.toUpperCase(), {
        x: 0.4, y: 0.15, w: 4, h: 0.3,
        fontSize: 8, fontFace: "Arial", color: textColor,
        bold: true, charSpacing: 3,
      });
    }
    slide.addText(`LOOKBOOK / ${pageNum}`, {
      x: 6.0, y: 0.15, w: 3.6, h: 0.3,
      fontSize: 8, fontFace: "Arial", color: textColor,
      align: "right", charSpacing: 2, italic: true,
    });

    // Left panel — product info (45% width)
    const leftW = 4.3;
    let infoY = 0.8;

    if (product.collection) {
      slide.addText(product.collection.toUpperCase(), {
        x: 0.5, y: infoY, w: leftW, h: 0.3,
        fontSize: 7, fontFace: "Arial", color: secondaryColor,
        charSpacing: 3,
      });
      infoY += 0.4;
    }

    slide.addText(product.name, {
      x: 0.5, y: infoY, w: leftW, h: 1.0,
      fontSize: 28, fontFace: "Georgia", color: textColor,
      bold: true, valign: "top", shrinkText: true,
    });
    infoY += 1.1;

    slide.addText(pageNum, {
      x: 0.5, y: infoY, w: leftW, h: 0.5,
      fontSize: 32, fontFace: "Georgia", color: accentColor,
      italic: true,
    });
    infoY += 0.6;

    slide.addShape(pptx.ShapeType.line, {
      x: 0.5, y: infoY, w: leftW, h: 0,
      line: { color: secondaryColor, width: 0.5 },
    });
    infoY += 0.2;

    if (product.description) {
      slide.addText(product.description.substring(0, 300), {
        x: 0.5, y: infoY, w: leftW, h: 1.0,
        fontSize: 10, fontFace: "Arial", color: secondaryColor,
        valign: "top",
      });
      infoY += 1.1;
    }

    if (showPrice) {
      const priceStr = formatPrice(product.price, product.currency);
      if (priceStr) {
        slide.addText(priceStr, {
          x: 0.5, y: infoY, w: leftW, h: 0.5,
          fontSize: 22, fontFace: "Georgia", color: primaryColor,
          bold: true,
        });
        infoY += 0.6;
      }
    }

    if (showCta) {
      const ctaUrl = product.productUrl || catalogUrl;
      if (ctaUrl) {
        slide.addShape(pptx.ShapeType.rect, {
          x: 0.5, y: infoY, w: 2.5, h: 0.35,
          fill: { type: "none" as const },
          line: { color: textColor, width: 0.5 },
        });
        slide.addText([{ text: "PRODUCT DETAILS →", options: { hyperlink: { url: ctaUrl } } }], {
          x: 0.5, y: infoY, w: 2.5, h: 0.35,
          fontSize: 7, fontFace: "Arial", color: textColor,
          bold: true, charSpacing: 2,
          align: "center", valign: "middle",
        });
      }
    }

    // Right panel — product image (55% width)
    const imgData = await fetchImageBase64(product.imageUrl);
    if (imgData) {
      slide.addImage({
        data: imgData,
        x: 5.0, y: 0.0, w: 5.0, h: 5.63,
        sizing: { type: "cover", w: 5.0, h: 5.63 },
      });
    }

    // Footer
    const specsText = product.category || product.collection || "";
    if (specsText) {
      slide.addText(specsText.toUpperCase(), {
        x: 0.4, y: 5.15, w: 4, h: 0.25,
        fontSize: 6, fontFace: "Arial", color: secondaryColor,
        charSpacing: 2,
      });
    }
    slide.addText(pageNum, {
      x: 6.0, y: 5.15, w: 3.6, h: 0.25,
      fontSize: 6, fontFace: "Arial", color: secondaryColor,
      align: "right",
    });

    if (watermark) {
      slide.addText("Created with LookbookAI", {
        x: 7.0, y: 5.35, w: 3.0, h: 0.2,
        fontSize: 6, fontFace: "Arial", color: "999999",
        align: "right",
      });
    }
  }

  // Closing slide
  if (brand?.name) {
    const closing = pptx.addSlide();
    closing.background = { color: bg };
    closing.addText("Thank You", {
      x: 0, y: 1.8, w: "100%", h: 0.9,
      fontSize: 36, fontFace: "Georgia", color: primaryColor,
      bold: true, align: "center",
    });
    closing.addShape(pptx.ShapeType.line, {
      x: 3.8, y: 2.8, w: 2.4, h: 0,
      line: { color: accentColor, width: 1 },
    });
    closing.addText(brand.name.toUpperCase(), {
      x: 0, y: 3.0, w: "100%", h: 0.5,
      fontSize: 14, fontFace: "Georgia", color: textColor,
      bold: true, align: "center", charSpacing: 3,
    });
    const contactLines: string[] = [];
    if (brand.websiteUrl) contactLines.push(brand.websiteUrl);
    if (brand.contactEmail) contactLines.push(brand.contactEmail);
    if (brand.contactPhone) contactLines.push(brand.contactPhone);
    if (contactLines.length > 0) {
      closing.addText(contactLines.join("\n"), {
        x: 0, y: 3.6, w: "100%", h: 1.0,
        fontSize: 10, fontFace: "Arial", color: secondaryColor,
        align: "center", lineSpacingMultiple: 1.8,
      });
    }
  }

  const buffer = (await pptx.write({ outputType: "nodebuffer" })) as Buffer;
  const slideCount = products.length + (brand?.name ? 2 : 0);

  return { buffer, slideCount };
}
