import PptxGenJS from "pptxgenjs";
import type { Product, ThemeColors, Orientation } from "@lookbook-ai/types";
import type { OptimizedImage } from "./optimize.js";
import { readFile } from "node:fs/promises";

export interface PptxGenerationOptions {
  products: Product[];
  images: Map<string, OptimizedImage>;
  theme: ThemeColors;
  orientation: Orientation;
  watermark: boolean;
  brandName?: string;
}

export interface PptxResult {
  buffer: Buffer;
  slideCount: number;
}

export async function generatePptx(
  options: PptxGenerationOptions,
): Promise<PptxResult> {
  const { products, images, theme, orientation, watermark, brandName } = options;

  const pptx = new PptxGenJS();
  const isLandscape = orientation === "landscape";

  pptx.layout = isLandscape ? "LAYOUT_16x9" : "LAYOUT_16x10";
  pptx.author = "LookbookAI";
  pptx.title = brandName ? `${brandName} Lookbook` : "Product Lookbook";

  for (let i = 0; i < products.length; i += 2) {
    const slide = pptx.addSlide();
    slide.background = { color: theme.background.replace("#", "") };

    const pageProducts = products.slice(i, i + 2);

    for (let j = 0; j < pageProducts.length; j++) {
      const product = pageProducts[j];
      const yOffset = j === 0 ? 0.3 : 3.8;
      const optimized = images.get(product.id);

      slide.addShape(pptx.ShapeType.rect, {
        x: 0.5,
        y: yOffset,
        w: 4.5,
        h: 3.2,
        fill: { color: theme.cardBackground.replace("#", "") },
        shadow: {
          type: "outer",
          blur: 10,
          offset: 3,
          color: "000000",
          opacity: 0.15,
        },
      });

      slide.addText(product.name, {
        x: 0.8,
        y: yOffset + 0.3,
        w: 3.9,
        h: 0.5,
        fontSize: 18,
        fontFace: "Georgia",
        color: theme.text.replace("#", ""),
        bold: true,
      });

      slide.addText(product.description, {
        x: 0.8,
        y: yOffset + 0.9,
        w: 3.9,
        h: 1.2,
        fontSize: 11,
        fontFace: "Arial",
        color: theme.secondary.replace("#", ""),
        valign: "top",
      });

      slide.addText(
        `${product.currency} ${(product.price / 100).toFixed(2)}`,
        {
          x: 0.8,
          y: yOffset + 2.3,
          w: 3.9,
          h: 0.4,
          fontSize: 16,
          fontFace: "Georgia",
          color: theme.primary.replace("#", ""),
          bold: true,
        },
      );

      if (optimized) {
        try {
          const imgBuffer = await readFile(optimized.cardImagePath);
          const base64 = imgBuffer.toString("base64");
          slide.addImage({
            data: `image/jpeg;base64,${base64}`,
            x: 5.5,
            y: yOffset,
            w: 3.5,
            h: 3.2,
            rounding: true,
          });
        } catch {
          // skip image if read fails
        }
      }
    }

    if (watermark) {
      slide.addText("Created with LookbookAI", {
        x: 0,
        y: 6.8,
        w: 10,
        h: 0.3,
        fontSize: 8,
        fontFace: "Arial",
        color: "999999",
        align: "center",
      });
    }
  }

  const buffer = (await pptx.write({ outputType: "nodebuffer" })) as Buffer;

  return {
    buffer,
    slideCount: Math.ceil(products.length / 2),
  };
}
