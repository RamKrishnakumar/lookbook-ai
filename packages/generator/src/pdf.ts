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
  templateId?: string;
  templateHtml: string;
  watermark: boolean;
  brand?: BrandInfo;
  showPrice?: boolean;
  showCta?: boolean;
  catalogUrl?: string;
}

export interface PdfResult {
  buffer: Buffer;
  pageCount: number;
}

export async function generatePdf(
  options: PdfGenerationOptions,
): Promise<PdfResult> {
  const { products, images, theme, orientation, templateId, templateHtml, watermark, brand, showPrice = true, showCta = true, catalogUrl } =
    options;

  const html = buildFullHtml(products, images, theme, orientation, templateId || "editorial", templateHtml, watermark, brand, showPrice, showCta, catalogUrl);

  const browser = await puppeteer.launch({
    headless: true,
    args: [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--allow-file-access-from-files",
      "--disable-dev-shm-usage",
      "--disable-gpu",
      "--js-flags=--max-old-space-size=512",
    ],
  });

  try {
    const page = await browser.newPage();

    await page.setUserAgent(
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    );

    await page.setContent(html, { waitUntil: "domcontentloaded" });

    await page.evaluate(`
      Promise.all(
        Array.from(document.querySelectorAll("img")).map(function(img) {
          if (img.complete && img.naturalWidth > 0) return Promise.resolve();
          return new Promise(function(resolve) {
            img.onload = resolve;
            img.onerror = function() {
              img.style.display = 'none';
              resolve();
            };
            setTimeout(resolve, 5000);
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
      timeout: 120000,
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
  if (!price || price <= 0) return "";
  const symbols: Record<string, string> = {
    USD: "$", EUR: "€", GBP: "£", INR: "₹", JPY: "¥", CAD: "C$", AUD: "A$",
  };
  const symbol = symbols[currency] || currency + " ";
  return `${symbol}${price.toLocaleString("en-US", { minimumFractionDigits: price % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 })}`;
}

function escapeHtml(str: string): string {
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function buildCtaHtml(product: Product, className: string, style: string): string {
  if (!product.productUrl) return "";
  return `<a href="${escapeHtml(product.productUrl)}" class="${className}" style="${style}; text-decoration: none;" target="_blank">PRODUCT DETAILS &rarr;</a>`;
}

// ============ Page builder dispatch ============

type PageBuilder = (
  product: Product, cardImage: string, bgImage: string, theme: ThemeColors,
  isGlass: boolean, brandName: string, pageNum: string, collectionLabel: string,
  orientation: Orientation, showPrice: boolean, showCta: boolean, catalogUrl?: string,
) => string;

const PAGE_BUILDERS: Record<string, PageBuilder> = {
  editorial: buildEditorialPage,
  sable: buildSablePage,
  stillhouse: buildStillhousePage,
  formindex: buildFormindexPage,
  fieldnotes: buildFieldnotesPage,
};

function buildFullHtml(
  products: Product[],
  images: Map<string, OptimizedImage> | undefined,
  theme: ThemeColors,
  orientation: Orientation,
  templateId: string,
  templateHtml: string,
  watermark: boolean,
  brand?: BrandInfo,
  showPrice = true,
  showCta = true,
  catalogUrl?: string,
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

  const builder = PAGE_BUILDERS[templateId] || PAGE_BUILDERS.editorial;

  products.forEach((product, index) => {
    const optimized = images?.get(product.id);
    const cardImage = optimized ? `file://${optimized.cardImagePath}` : product.imageUrl;
    const bgImage = optimized ? `file://${optimized.backgroundImagePath}` : product.imageUrl;
    const pageNum = String(index + 1).padStart(2, "0");
    const collectionLabel = product.collection ? product.collection.split("|")[0].trim() : "";

    const effectiveProduct = { ...product };
    if (showCta && !effectiveProduct.productUrl && catalogUrl) {
      effectiveProduct.productUrl = catalogUrl;
    }
    if (!showCta) {
      effectiveProduct.productUrl = undefined;
    }
    pages.push(builder(effectiveProduct, cardImage, bgImage, theme, isGlass, brandName, pageNum, collectionLabel, orientation, showPrice, showCta, catalogUrl));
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

  const watermarkHtml = watermark ? `<div class="watermark">Created with LookbookAI</div>` : "";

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

// ============ EDITORIAL (existing) ============

function buildEditorialPage(
  product: Product, cardImage: string, bgImage: string, theme: ThemeColors,
  isGlass: boolean, brandName: string, pageNum: string, collectionLabel: string,
  orientation: Orientation, showPrice: boolean,
): string {
  if (orientation === "landscape") {
    return buildEditorialLandscape(product, cardImage, bgImage, theme, isGlass, brandName, pageNum, collectionLabel, showPrice);
  }
  return buildEditorialPortrait(product, cardImage, bgImage, theme, isGlass, brandName, pageNum, collectionLabel, showPrice);
}

function buildEditorialLandscape(
  product: Product, cardImage: string, bgImage: string, theme: ThemeColors,
  isGlass: boolean, brandName: string, pageNum: string, collectionLabel: string,
  showPrice: boolean,
): string {
  const infoClass = isGlass ? "product-info glass" : "product-info";
  const infoStyle = isGlass ? "" : `background-color: ${theme.cardBackground};`;
  const glassBgHtml = isGlass
    ? `<div class="glass-bg" style="background-image: url('${bgImage}');"></div><div class="glass-overlay"></div>` : "";
  const collectionHtml = product.collection
    ? `<p class="product-collection" style="color: ${theme.accent};">${escapeHtml(product.collection)}</p>` : "";
  const headerHtml = brandName
    ? `<div class="page-header" style="background: ${theme.background};"><span class="page-header-brand" style="color: ${theme.text};">${escapeHtml(brandName)}</span><span class="page-header-label" style="color: ${theme.text};">Collection</span></div>` : "";
  const badgeHtml = collectionLabel
    ? `<div class="image-badge"><span>${escapeHtml(collectionLabel)}</span></div>` : "";
  const priceStr = showPrice ? formatPrice(product.price, product.currency) : "";
  const priceHtml = priceStr ? `<div class="product-price-row"><p class="product-price-label" style="color: ${theme.secondary};">Price</p><p class="product-price" style="color: ${theme.primary};">${priceStr}</p></div>` : "";

  return `<div class="page product-page landscape" style="background: ${theme.background};">${headerHtml}<div class="product-body"><div class="${infoClass}" style="${infoStyle}">${glassBgHtml}<div class="info-inner"><span class="product-number" style="color: ${theme.text};">${pageNum}</span>${collectionHtml}<h2 class="product-name" style="color: ${theme.text};">${escapeHtml(product.name)}</h2><div class="product-divider"></div><p class="product-description" style="color: ${theme.secondary};">${escapeHtml(product.description)}</p>${priceHtml}</div></div><div class="product-image-panel">${badgeHtml}<img src="${cardImage}" alt="${escapeHtml(product.name)}" /></div></div></div>`;
}

function buildEditorialPortrait(
  product: Product, cardImage: string, bgImage: string, theme: ThemeColors,
  isGlass: boolean, brandName: string, pageNum: string, collectionLabel: string,
  showPrice: boolean,
): string {
  const collectionHtml = product.collection
    ? `<p class="product-collection" style="color: ${theme.accent};">${escapeHtml(product.collection)}</p>` : "";
  const badgeHtml = collectionLabel
    ? `<div class="portrait-collection-badge"><span>${escapeHtml(collectionLabel)}</span></div>` : "";
  const headerHtml = brandName
    ? `<div class="portrait-header" style="background: ${theme.background};"><span class="portrait-header-brand" style="color: ${theme.text};">${escapeHtml(brandName)}</span><span class="portrait-header-num" style="color: ${theme.text};">${pageNum}</span></div>` : "";
  const imageSectionClass = isGlass ? "portrait-image-section glass-bg" : "portrait-image-section";
  const glassBgHtml = isGlass
    ? `<div class="portrait-glass-bg" style="background-image: url('${bgImage}');"></div><div class="portrait-glass-tint"></div>` : "";
  const priceStr = showPrice ? formatPrice(product.price, product.currency) : "";
  const priceHtml = priceStr ? `<div class="product-price-row"><p class="product-price-label" style="color: ${theme.secondary};">Price</p><p class="product-price" style="color: ${theme.primary};">${priceStr}</p></div>` : "";

  return `<div class="page product-page portrait" style="background: ${theme.background};">${headerHtml}<div class="${imageSectionClass}">${glassBgHtml}${badgeHtml}<img src="${cardImage}" alt="${escapeHtml(product.name)}" /></div><div class="portrait-info-section" style="background: ${isGlass ? "rgba(0,0,0,0.3)" : theme.cardBackground};">${collectionHtml}<h2 class="product-name" style="color: ${theme.text};">${escapeHtml(product.name)}</h2><div class="product-divider"></div><p class="product-description" style="color: ${theme.secondary};">${escapeHtml(product.description)}</p>${priceHtml}</div></div>`;
}

// ============ SABLE ============

function buildSablePage(
  product: Product, cardImage: string, _bgImage: string, theme: ThemeColors,
  _isGlass: boolean, brandName: string, pageNum: string, collectionLabel: string,
  orientation: Orientation, showPrice: boolean,
): string {
  const headerHtml = `<div class="sable-header" style="color: ${theme.text};"><span class="sable-header-brand">${escapeHtml(brandName || "LOOKBOOK")}</span><span class="sable-header-label">LOOKBOOK / ${pageNum}</span></div>`;

  const collectionHtml = collectionLabel
    ? `<p class="sable-collection" style="color: ${theme.secondary};">${escapeHtml(collectionLabel.toUpperCase())}</p>` : "";

  const footerHtml = `<div class="sable-footer" style="color: ${theme.secondary};"><span class="sable-specs">${escapeHtml(product.category || product.collection || "")}</span><span class="sable-plate">${pageNum}</span></div>`;
  const priceStr = showPrice ? formatPrice(product.price, product.currency) : "";
  const priceLandHtml = priceStr ? `<p class="sable-price" style="color: ${theme.text};">${priceStr}</p>` : "";
  const pricePortHtml = priceStr ? `<p class="sable-price" style="color: ${theme.text};">${priceStr}</p>` : "";
  const ctaHtml = buildCtaHtml(product, "sable-cta", `border-color: ${theme.text}; color: ${theme.text}`);

  if (orientation === "landscape") {
    return `<div class="page sable-landscape" style="background: ${theme.background};">${headerHtml}<div class="sable-body"><div class="sable-info">${collectionHtml}<h2 class="sable-name" style="color: ${theme.text};">${escapeHtml(product.name)}</h2><p class="sable-number" style="color: ${theme.accent};">${pageNum}</p><div class="sable-rule" style="background: ${theme.secondary};"></div><p class="sable-label" style="color: ${theme.secondary};">THE DETAILS</p><p class="sable-desc" style="color: ${theme.secondary};">${escapeHtml(product.description)}</p>${priceLandHtml}${ctaHtml}</div><div class="sable-image-panel"><img src="${cardImage}" alt="${escapeHtml(product.name)}" /></div></div>${footerHtml}</div>`;
  }

  return `<div class="page sable-portrait" style="background: ${theme.background};">${headerHtml}<div class="sable-portrait-image"><img src="${cardImage}" alt="${escapeHtml(product.name)}" /></div><div class="sable-portrait-info">${collectionHtml}<h2 class="sable-name" style="color: ${theme.text};">${escapeHtml(product.name)} <span class="sable-number-inline" style="color: ${theme.accent};">${pageNum}</span></h2><div class="sable-rule" style="background: ${theme.secondary};"></div><div class="sable-portrait-row"><p class="sable-desc" style="color: ${theme.secondary};">${escapeHtml(product.description)}</p>${pricePortHtml}</div>${ctaHtml}</div>${footerHtml}</div>`;
}

// ============ STILL HOUSE ============

function buildStillhousePage(
  product: Product, cardImage: string, _bgImage: string, theme: ThemeColors,
  _isGlass: boolean, brandName: string, pageNum: string, collectionLabel: string,
  orientation: Orientation, showPrice: boolean,
): string {
  const headerHtml = `<div class="stillhouse-header" style="color: ${theme.text};"><span class="stillhouse-header-brand">${escapeHtml(brandName || "LOOKBOOK")}</span><span class="stillhouse-header-label">LOOKBOOK / ${pageNum}</span></div>`;

  const collectionHtml = `<p class="stillhouse-collection" style="color: ${theme.secondary};">${pageNum} / ${escapeHtml(collectionLabel.toUpperCase() || "COLLECTION")}</p>`;

  const nameParts = product.name.split(" ");
  const mainName = nameParts.slice(0, -1).join(" ") || product.name;
  const accentWord = nameParts.length > 1 ? nameParts[nameParts.length - 1] : "";

  const nameHtml = accentWord
    ? `<h2 class="stillhouse-name" style="color: ${theme.text};">${escapeHtml(mainName)}<br/><span class="stillhouse-name-accent" style="color: ${theme.accent};">${escapeHtml(accentWord)}</span></h2>`
    : `<h2 class="stillhouse-name" style="color: ${theme.text};">${escapeHtml(product.name)}</h2>`;

  const specsText = product.category || product.collection || "";
  const footerHtml = `<div class="stillhouse-footer" style="color: ${theme.secondary};"><span class="stillhouse-specs">${escapeHtml(specsText.toUpperCase())}</span><span class="stillhouse-plate">PLATE ${pageNum}</span></div>`;
  const priceStr = showPrice ? formatPrice(product.price, product.currency) : "";
  const priceHtml = priceStr ? `<p class="stillhouse-price" style="color: ${theme.text};">${priceStr}</p>` : "";
  const ctaHtml = buildCtaHtml(product, "stillhouse-cta", `background: ${theme.text}; color: ${theme.background}`);

  if (orientation === "landscape") {
    return `<div class="page stillhouse-landscape" style="background: ${theme.background};">${headerHtml}<div class="stillhouse-body"><div class="stillhouse-image-panel"><img src="${cardImage}" alt="${escapeHtml(product.name)}" /></div><div class="stillhouse-info">${collectionHtml}${nameHtml}<div class="stillhouse-rule" style="background: ${theme.secondary};"></div><p class="stillhouse-desc" style="color: ${theme.secondary};">${escapeHtml(product.description)}</p>${priceHtml}${ctaHtml}</div></div>${footerHtml}</div>`;
  }

  return `<div class="page stillhouse-portrait" style="background: ${theme.background};">${headerHtml}<div class="stillhouse-portrait-image"><img src="${cardImage}" alt="${escapeHtml(product.name)}" /></div><div class="stillhouse-portrait-info">${collectionHtml}${nameHtml}<p class="stillhouse-desc" style="color: ${theme.secondary};">${escapeHtml(product.description)}</p>${priceHtml}${ctaHtml}</div>${footerHtml}</div>`;
}

// ============ FORM INDEX ============

function buildFormindexPage(
  product: Product, cardImage: string, _bgImage: string, theme: ThemeColors,
  _isGlass: boolean, brandName: string, pageNum: string, collectionLabel: string,
  orientation: Orientation, showPrice: boolean,
): string {
  const headerHtml = `<div class="formindex-header" style="color: ${theme.text};"><span class="formindex-header-brand">${escapeHtml(brandName || "FORM INDEX")}</span><span class="formindex-header-label">EDITION / ${pageNum}</span></div>`;

  const collectionHtml = `<p class="formindex-collection" style="color: ${theme.accent};">${pageNum} / ${escapeHtml(collectionLabel.toUpperCase() || "OBJECTS")}</p>`;

  const specsText = product.category || product.collection || "";
  const footerHtml = `<div class="formindex-footer" style="color: ${theme.secondary};"><span class="formindex-specs">${escapeHtml(specsText.toUpperCase())}</span><span class="formindex-plate">PLATE ${pageNum}</span></div>`;

  const priceStr = showPrice ? formatPrice(product.price, product.currency) : "";
  const priceHtml = priceStr ? `<p class="formindex-price" style="color: ${theme.accent};">${priceStr}</p>` : "";
  const ctaHtml = buildCtaHtml(product, "formindex-cta", `border-color: ${theme.accent}; color: ${theme.accent}`);

  if (orientation === "landscape") {
    return `<div class="page formindex-landscape" style="background: ${theme.background};">${headerHtml}<div class="formindex-body"><div class="formindex-info">${collectionHtml}<h2 class="formindex-name" style="color: ${theme.text};">${escapeHtml(product.name)}</h2><p class="formindex-desc" style="color: ${theme.secondary};">${escapeHtml(product.description)}</p>${priceHtml}${ctaHtml}</div><div class="formindex-image-panel"><img src="${cardImage}" alt="${escapeHtml(product.name)}" /></div></div>${footerHtml}</div>`;
  }

  return `<div class="page formindex-portrait" style="background: ${theme.background};">${headerHtml}<div class="formindex-portrait-top">${collectionHtml}<h2 class="formindex-name" style="color: ${theme.text};">${escapeHtml(product.name)}</h2></div><div class="formindex-portrait-image"><img src="${cardImage}" alt="${escapeHtml(product.name)}" /></div><div class="formindex-portrait-bottom"><p class="formindex-desc" style="color: ${theme.secondary};">${escapeHtml(product.description)}</p>${priceHtml}${ctaHtml}</div>${footerHtml}</div>`;
}

// ============ FIELDNOTES ============

function buildFieldnotesPage(
  product: Product, cardImage: string, _bgImage: string, theme: ThemeColors,
  _isGlass: boolean, brandName: string, pageNum: string, collectionLabel: string,
  orientation: Orientation, showPrice: boolean,
): string {
  const badgesHtml = `<div class="fieldnotes-badges"><span class="fieldnotes-badge">${escapeHtml(brandName || "FIELDNOTES")}</span><span class="fieldnotes-badge">LOOKBOOK / ${pageNum}</span></div>`;

  const collectionHtml = `<p class="fieldnotes-collection">${pageNum} / ${escapeHtml(collectionLabel.toUpperCase() || "COLLECTION")}</p>`;

  const nameParts = product.name.split(" ");
  const mainName = nameParts.slice(0, -1).join(" ") || product.name;
  const accentWord = nameParts.length > 1 ? nameParts[nameParts.length - 1] : "";

  const nameHtml = accentWord
    ? `<h2 class="fieldnotes-name">${escapeHtml(mainName)}<br/><span class="fieldnotes-name-accent" style="color: ${theme.accent};">${escapeHtml(accentWord)}</span></h2>`
    : `<h2 class="fieldnotes-name">${escapeHtml(product.name)}</h2>`;

  const pageClass = orientation === "landscape" ? "fieldnotes-landscape" : "fieldnotes-portrait";
  const priceStr = showPrice ? formatPrice(product.price, product.currency) : "";
  const priceHtml = priceStr ? `<p class="fieldnotes-price">${priceStr}</p>` : "";

  const ctaHtml = product.productUrl ? `<a href="${escapeHtml(product.productUrl)}" class="fieldnotes-cta" style="text-decoration: none;" target="_blank">PRODUCT DETAILS &rarr;</a>` : "";

  return `<div class="page ${pageClass}"><div class="fieldnotes-hero"><img src="${cardImage}" alt="${escapeHtml(product.name)}" /></div>${badgesHtml}<div class="fieldnotes-card" style="background: rgba(255,255,255,0.95);">${collectionHtml}${nameHtml}<p class="fieldnotes-desc">${escapeHtml(product.description)}</p><div class="fieldnotes-card-bottom">${priceHtml}${ctaHtml}</div></div></div>`;
}
