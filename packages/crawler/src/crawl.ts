import puppeteer from "puppeteer";
import type { PlatformAdapter, ExtractedProduct, CrawlResult } from "./extract";
import { extractFromJsonLd, extractFromOpenGraph, extractGenericProducts } from "./extract";
import { shopifyAdapter, tryShopifyJsonApi } from "./platforms/shopify";
import { woocommerceAdapter } from "./platforms/woocommerce";
import { aiExtractProducts } from "./ai-extract";

const adapters: PlatformAdapter[] = [shopifyAdapter, woocommerceAdapter];

export interface CrawlOptions {
  url: string;
  timeout?: number;
  maxProducts?: number;
  geminiApiKey?: string;
}

type PuppeteerPage = Awaited<ReturnType<Awaited<ReturnType<typeof puppeteer.launch>>["newPage"]>>;

export async function crawlProducts(options: CrawlOptions): Promise<CrawlResult> {
  const { url, timeout = 45000, maxProducts = 100, geminiApiKey } = options;

  const browser = await puppeteer.launch({
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  });

  try {
    const page = await browser.newPage();

    await page.setUserAgent(
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    );

    await page.setViewport({ width: 1440, height: 900 });

    await page.goto(url, {
      waitUntil: "networkidle2",
      timeout,
    });

    const hasHash = url.includes("#") && url.split("#")[1]?.length > 0;
    if (hasHash) {
      await delay(3000);
      await autoScroll(page);
      await delay(2000);
    }

    const pageTitle = await page.title();

    // Check if page is Shopify — try JSON API first (most reliable)
    const initialHtml = await page.content();
    const isShopify = shopifyAdapter.detect(initialHtml, url);

    if (isShopify) {
      const apiProducts = await tryShopifyJsonApi(url, page);
      if (apiProducts.length > 0) {
        return finalize(apiProducts, "platform", url, pageTitle, maxProducts);
      }
      await page.goto(url, { waitUntil: "networkidle2", timeout });
    }

    // Wait for SPA content to render — look for product-like elements
    await waitForContent(page);
    await autoScroll(page);
    await delay(1000);

    // Extra wait for price elements to render (SPAs often load prices async)
    await waitForPrices(page);

    const html = await page.content();

    let products: ExtractedProduct[] = [];
    let source: CrawlResult["source"] = "generic";

    // 0. AI-powered extraction (most reliable, if API key available)
    if (geminiApiKey) {
      const pageText = await page.evaluate(`document.body.innerText`) as string;
      const imageUrls = await page.evaluate(`
        Array.from(document.querySelectorAll('img')).map(function(img) {
          return img.src || img.dataset.src || '';
        }).filter(function(src) { return src && src.startsWith('http'); })
      `) as string[];

      const aiProducts = await aiExtractProducts(pageText, imageUrls, geminiApiKey);
      if (aiProducts.length > 0) {
        const missingPrices = aiProducts.filter((p) => !p.price || p.price <= 0).length;
        if (missingPrices > aiProducts.length * 0.5) {
          const domPrices = await extractDomPrices(page);
          if (domPrices.length > 0) {
            for (const aiProd of aiProducts) {
              if (aiProd.price && aiProd.price > 0) continue;
              const match = domPrices.find((dp) =>
                dp.name && aiProd.name &&
                (aiProd.name.toLowerCase().includes(dp.name.toLowerCase()) ||
                 dp.name.toLowerCase().includes(aiProd.name.toLowerCase().split(" ")[0]))
              );
              if (match) {
                aiProd.price = match.price;
                aiProd.currency = match.currency || aiProd.currency;
                if (match.productUrl) aiProd.productUrl = match.productUrl;
              }
            }
          }
        }
        return finalize(aiProducts, "generic", url, pageTitle, maxProducts);
      }
    }

    // 1. Platform-specific adapters (DOM-based)
    for (const adapter of adapters) {
      if (adapter.detect(html, url)) {
        products = adapter.extract(html, url);
        if (products.length > 0) {
          source = "platform";
          break;
        }
      }
    }

    // 2. JSON-LD structured data
    if (products.length === 0) {
      products = extractFromJsonLd(html);
      if (products.length > 0) source = "json-ld";
    }

    // 3. Open Graph meta (single product pages)
    if (products.length === 0) {
      const ogProduct = extractFromOpenGraph(html);
      if (ogProduct) {
        products = [ogProduct];
        source = "og-meta";
      }
    }

    // 4. Generic DOM extraction
    if (products.length === 0) {
      products = extractGenericProducts(html, url);
      if (products.length > 0) source = "generic";
    }

    // 5. Aggressive image+text extraction
    if (products.length === 0) {
      products = await aggressiveExtract(page, url);
      if (products.length > 0) source = "generic";
    }

    // 6. SPA deep crawl — click category nav links
    if (products.length <= 1) {
      const deepProducts = await deepCrawlSPA(page, url);
      if (deepProducts.length > products.length) {
        products = deepProducts;
        source = "generic";
      }
    }

    return finalize(products, source, url, pageTitle, maxProducts);
  } finally {
    await browser.close();
  }
}

function finalize(
  products: ExtractedProduct[],
  source: CrawlResult["source"],
  url: string,
  pageTitle: string | undefined,
  maxProducts: number,
): CrawlResult {
  // Resolve relative image URLs
  products = products.map((p) => ({
    ...p,
    imageUrl: resolveUrl(p.imageUrl, url),
  }));

  // Deduplicate by name
  const seen = new Set<string>();
  products = products.filter((p) => {
    if (!p.name || seen.has(p.name)) return false;
    seen.add(p.name);
    return true;
  });

  return {
    products: products.slice(0, maxProducts),
    source,
    url,
    pageTitle,
  };
}

async function waitForContent(page: PuppeteerPage): Promise<void> {
  // Wait up to 8 seconds for product-like content to appear
  const productSelectors = [
    "img",
    "[class*='product']",
    "[class*='Product']",
    "[class*='card']",
    "[class*='Card']",
    "[class*='item']",
    "[class*='catalog']",
    "[class*='grid']",
    "article",
  ];

  for (const selector of productSelectors) {
    try {
      await page.waitForSelector(selector, { timeout: 3000 });
      // Found something, wait a bit more for full render
      await delay(2000);
      return;
    } catch {
      // Try next selector
    }
  }

  // Fallback: just wait
  await delay(4000);
}

async function extractDomPrices(page: PuppeteerPage): Promise<Array<{ name: string; price: number; currency?: string; productUrl?: string }>> {
  return await page.evaluate(`
    (function() {
      var results = [];
      var seen = new Set();

      // Find all elements that contain currency symbols
      var allElements = document.querySelectorAll('*');
      var priceElements = [];
      for (var i = 0; i < allElements.length; i++) {
        var el = allElements[i];
        if (el.children.length > 5) continue;
        var text = (el.textContent || '').trim();
        if (text.length > 200) continue;
        if (/[₹$€£¥]\\s*[\\d,]+/.test(text) || /Rs\\.?\\s*[\\d,]+/.test(text)) {
          priceElements.push(el);
        }
      }

      for (var p = 0; p < priceElements.length; p++) {
        var priceEl = priceElements[p];
        var priceText = priceEl.textContent.trim();

        // Walk up to find product card container
        var card = priceEl.closest('[class*="card"], [class*="Card"], [class*="product"], [class*="Product"], [class*="item"], [class*="Item"], article, li');
        if (!card) {
          card = priceEl.parentElement;
          if (card) card = card.parentElement;
          if (card) card = card.parentElement;
        }
        if (!card) continue;

        // Find product name in card
        var heading = card.querySelector('h1, h2, h3, h4, h5, h6');
        if (!heading) heading = card.querySelector('[class*="title"], [class*="Title"], [class*="name"], [class*="Name"]');
        if (!heading) {
          var links = card.querySelectorAll('a');
          for (var j = 0; j < links.length; j++) {
            var lt = links[j].textContent.trim();
            if (lt && lt.length > 2 && lt.length < 150 && !/[₹$€£¥]/.test(lt)) {
              heading = links[j];
              break;
            }
          }
        }
        var name = heading ? heading.textContent.trim() : '';
        if (!name || name.length < 2 || seen.has(name)) continue;
        seen.add(name);

        // Extract first price (current/discounted)
        var match = priceText.match(/[₹$€£¥]\\s*([\\d,]+\\.?\\d*)/);
        var price = match ? parseFloat(match[1].replace(/,/g, '')) : null;
        if (!price) continue;

        var currency = null;
        if (priceText.includes('₹') || /Rs\\.?/.test(priceText)) currency = 'INR';
        else if (priceText.includes('$')) currency = 'USD';
        else if (priceText.includes('€')) currency = 'EUR';
        else if (priceText.includes('£')) currency = 'GBP';

        var link = card.querySelector('a[href]');
        var productUrl = null;
        if (link) {
          var href = link.href || '';
          if (href.startsWith('http')) productUrl = href;
        }

        results.push({ name: name, price: price, currency: currency, productUrl: productUrl });
      }
      return results;
    })()
  `) as Array<{ name: string; price: number; currency?: string; productUrl?: string }>;
}

async function waitForPrices(page: PuppeteerPage): Promise<void> {
  try {
    const hasPrices = await page.evaluate(`
      (function() {
        var text = document.body.innerText || '';
        return /[₹$€£¥]\\s*[\\d,]+/.test(text) || /Rs\\.?\\s*[\\d,]+/.test(text) || /MRP/.test(text);
      })()
    `);
    if (hasPrices) return;
    await delay(3000);
    const hasPricesRetry = await page.evaluate(`
      (function() {
        var text = document.body.innerText || '';
        return /[₹$€£¥]\\s*[\\d,]+/.test(text) || /Rs\\.?\\s*[\\d,]+/.test(text);
      })()
    `);
    if (!hasPricesRetry) {
      await delay(2000);
    }
  } catch {
    await delay(2000);
  }
}

async function deepCrawlSPA(page: PuppeteerPage, baseUrl: string): Promise<ExtractedProduct[]> {
  const allProducts: ExtractedProduct[] = [];

  // Find clickable category/nav elements
  const categoryElements = await page.evaluate(`
    (function() {
      var results = [];
      var seen = new Set();

      // All clickable elements that might be category links
      var elements = document.querySelectorAll('a, button, [role="tab"], [role="button"]');

      for (var i = 0; i < elements.length; i++) {
        var el = elements[i];
        var text = (el.textContent || '').trim();

        // Filter: skip too short/long, skip common non-category items
        if (!text || text.length > 60 || text.length < 2) continue;
        var lower = text.toLowerCase();
        if (['home', 'about', 'contact', 'login', 'signup', 'sign up', 'sign in',
             'cart', 'checkout', 'search', 'menu', 'close', 'back', 'logo',
             'facebook', 'instagram', 'twitter', 'whatsapp', 'youtube',
             'privacy', 'terms', 'policy', 'faq', 'help', 'support'].includes(lower)) continue;

        // Skip if element is in header/footer (usually site nav, not catalog nav)
        var parent = el.closest('header, footer');
        if (parent) continue;

        // Check if element is in a nav, sidebar, aside, or tab-like container
        var container = el.closest('nav, aside, [class*="sidebar"], [class*="Sidebar"], [class*="side-nav"], [class*="SideNav"], [class*="category"], [class*="Category"], [class*="filter"], [class*="Filter"], [class*="tab"], [class*="Tab"], [role="tablist"], [class*="menu"], [class*="Menu"]');
        if (!container) continue;

        if (seen.has(text)) continue;
        seen.add(text);

        // Get bounding rect to verify it's visible
        var rect = el.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) continue;

        results.push({ text: text, index: i });
      }
      return results;
    })()
  `) as Array<{ text: string; index: number }>;

  if (categoryElements.length === 0) return [];

  // Limit to 20 categories max
  const toClick = categoryElements.slice(0, 20);

  for (const cat of toClick) {
    try {
      // Click element by matching text content
      const clicked = await page.evaluate(`
        (function() {
          var elements = document.querySelectorAll('a, button, [role="tab"], [role="button"]');
          for (var i = 0; i < elements.length; i++) {
            if ((elements[i].textContent || '').trim() === ${JSON.stringify(cat.text)}) {
              var container = elements[i].closest('nav, aside, [class*="sidebar"], [class*="Sidebar"], [class*="category"], [class*="Category"], [class*="filter"], [class*="Filter"], [class*="tab"], [class*="Tab"], [role="tablist"], [class*="menu"], [class*="Menu"]');
              if (container) {
                elements[i].click();
                return true;
              }
            }
          }
          return false;
        })()
      `);

      if (!clicked) continue;

      // Wait for content update
      await delay(2000);
      await autoScroll(page);
      await delay(500);

      const categoryHtml = await page.content();

      // Extract from updated page
      let extracted = extractGenericProducts(categoryHtml, baseUrl);

      // Try JSON-LD too
      if (extracted.length === 0) {
        extracted = extractFromJsonLd(categoryHtml);
      }

      // Try aggressive extraction
      if (extracted.length === 0) {
        extracted = await aggressiveExtract(page, baseUrl);
      }

      // Tag products with category
      for (const product of extracted) {
        if (!product.collection) {
          product.collection = cat.text;
        }
        allProducts.push(product);
      }
    } catch {
      // Skip failed clicks
    }
  }

  return allProducts;
}

async function aggressiveExtract(page: PuppeteerPage, _baseUrl: string): Promise<ExtractedProduct[]> {
  const products = await page.evaluate(`
    (function() {
      var products = [];
      var seen = new Set();

      // Strategy 1: Find all visible images above a minimum size, look for nearby text
      var images = document.querySelectorAll('img');
      for (var i = 0; i < images.length; i++) {
        var img = images[i];
        var src = img.src || img.dataset.src || img.dataset.lazySrc || '';
        if (!src) continue;

        // Skip tiny images, logos, icons
        var rect = img.getBoundingClientRect();
        if (rect.width < 60 || rect.height < 60) continue;
        if (src.includes('logo') || src.includes('icon') || src.includes('avatar') ||
            src.includes('banner') || src.includes('slider') || src.includes('hero')) continue;

        // Walk up to find a card-like container
        var card = img.closest('[class*="card"], [class*="Card"], [class*="product"], [class*="Product"], [class*="item"], [class*="Item"], article, li, [class*="grid"], [class*="Grid"], [class*="col"], [class*="Col"]');
        if (!card) {
          // Try parent and grandparent
          card = img.parentElement;
          if (card) card = card.parentElement;
        }
        if (!card) continue;

        // Find product name — heading or title-like element
        var heading = card.querySelector('h1, h2, h3, h4, h5, h6');
        if (!heading) heading = card.querySelector('[class*="title"], [class*="Title"], [class*="name"], [class*="Name"]');
        if (!heading) {
          // Try finding a link with text
          var links = card.querySelectorAll('a');
          for (var j = 0; j < links.length; j++) {
            var linkText = links[j].textContent.trim();
            if (linkText && linkText.length > 2 && linkText.length < 150) {
              heading = links[j];
              break;
            }
          }
        }

        var name = heading ? heading.textContent.trim() : '';
        if (!name || name.length < 2 || name.length > 200 || seen.has(name)) continue;
        seen.add(name);

        // Find price — class-based first, then symbol scan in card text
        var priceEl = card.querySelector('[class*="price"], [class*="Price"], [class*="cost"], [class*="amount"], [class*="Amount"], [class*="sale"], [class*="Sale"]');
        var priceText = priceEl ? priceEl.textContent.trim() : '';

        // If no price found via class, scan all text in card for currency symbols
        if (!priceText) {
          var allSpans = card.querySelectorAll('span, p, div, strong, b, em, small');
          for (var s = 0; s < allSpans.length; s++) {
            var spanText = (allSpans[s].textContent || '').trim();
            if (/[₹$€£¥]/.test(spanText) || /Rs\.?\s*\d/.test(spanText)) {
              priceText = spanText;
              break;
            }
          }
        }
        // If still no price, check card's direct text for currency patterns
        if (!priceText) {
          var cardText = card.textContent || '';
          var currMatch = cardText.match(/[₹$€£¥]\s*[\d,]+\.?\d*/);
          if (currMatch) priceText = currMatch[0];
        }

        // Extract the FIRST (discounted/current) price, not the strikethrough original
        var priceMatch = priceText.match(/[₹$€£¥]\s*([\d,]+\.?\d*)/);
        var price = priceMatch ? parseFloat(priceMatch[1].replace(/,/g, '')) : null;
        // Fallback: plain number pattern
        if (!price) {
          var plainMatch = priceText.match(/([\d,]+\.?\d*)/);
          price = plainMatch ? parseFloat(plainMatch[1].replace(/,/g, '')) : null;
        }

        // Currency detection from price text
        var currency = null;
        if (priceText.includes('₹') || /Rs\.?/.test(priceText)) currency = 'INR';
        else if (priceText.includes('$')) currency = 'USD';
        else if (priceText.includes('€')) currency = 'EUR';
        else if (priceText.includes('£')) currency = 'GBP';

        // Find product URL from link
        var productUrl = null;
        var productLink = card.querySelector('a[href]');
        if (productLink) {
          var href = productLink.href || productLink.getAttribute('href') || '';
          if (href && href.startsWith('http') && !href.includes('javascript:')) {
            productUrl = href;
          }
        }

        // Find description
        var descEl = card.querySelector('p, [class*="desc"], [class*="Desc"], [class*="subtitle"], [class*="Subtitle"]');
        var desc = descEl ? descEl.textContent.trim() : '';
        if (desc === name) desc = '';

        products.push({
          name: name,
          price: price,
          currency: currency,
          imageUrl: src,
          productUrl: productUrl,
          description: desc ? desc.substring(0, 500) : '',
        });
      }

      // Strategy 2: Look for repeated structures (product grids)
      if (products.length === 0) {
        var containers = document.querySelectorAll('[class*="grid"], [class*="Grid"], [class*="list"], [class*="List"], [class*="collection"], [class*="Collection"]');
        for (var c = 0; c < containers.length; c++) {
          var children = containers[c].children;
          if (children.length < 3) continue;

          // Check if children have similar structure (repeated pattern = product grid)
          var firstTag = children[0].tagName;
          var sameTag = 0;
          for (var k = 0; k < children.length; k++) {
            if (children[k].tagName === firstTag) sameTag++;
          }
          if (sameTag < children.length * 0.7) continue;

          // Extract from each child as a potential product card
          for (var m = 0; m < children.length; m++) {
            var child = children[m];
            var childImg = child.querySelector('img');
            var childHeading = child.querySelector('h1, h2, h3, h4, h5, h6, [class*="title"], [class*="Title"], [class*="name"], [class*="Name"]');
            var childName = childHeading ? childHeading.textContent.trim() : '';
            var childSrc = childImg ? (childImg.src || childImg.dataset.src || '') : '';

            if (childName && !seen.has(childName) && childName.length > 2) {
              seen.add(childName);
              var childPriceEl = child.querySelector('[class*="price"], [class*="Price"], [class*="sale"], [class*="Sale"]');
              var childPriceText = childPriceEl ? childPriceEl.textContent.trim() : '';
              if (!childPriceText) {
                var childAllText = child.textContent || '';
                var childCurrMatch = childAllText.match(/[₹$€£¥]\s*([\d,]+\.?\d*)/);
                if (childCurrMatch) childPriceText = childCurrMatch[0];
              }
              var childPriceMatch = childPriceText.match(/[₹$€£¥]\s*([\d,]+\.?\d*)/);
              var childPrice = childPriceMatch ? parseFloat(childPriceMatch[1].replace(/,/g, '')) : null;
              if (!childPrice) {
                var childPlainMatch = childPriceText.match(/([\d,]+\.?\d*)/);
                childPrice = childPlainMatch ? parseFloat(childPlainMatch[1].replace(/,/g, '')) : null;
              }
              var childCurrency = null;
              if (childPriceText.includes('₹') || /Rs\.?/.test(childPriceText)) childCurrency = 'INR';
              else if (childPriceText.includes('$')) childCurrency = 'USD';
              var childLink = child.querySelector('a[href]');
              var childProductUrl = null;
              if (childLink) {
                var childHref = childLink.href || childLink.getAttribute('href') || '';
                if (childHref && childHref.startsWith('http')) childProductUrl = childHref;
              }

              products.push({
                name: childName,
                price: childPrice,
                currency: childCurrency,
                imageUrl: childSrc,
                productUrl: childProductUrl,
                description: '',
              });
            }
          }
          if (products.length > 0) break;
        }
      }

      return products;
    })()
  `) as ExtractedProduct[];

  return products;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function autoScroll(page: { evaluate: (expr: string) => Promise<unknown> }): Promise<void> {
  await page.evaluate(`
    new Promise(function(resolve) {
      var totalHeight = 0;
      var distance = 400;
      var maxScrolls = 20;
      var scrolls = 0;
      var timer = setInterval(function() {
        window.scrollBy(0, distance);
        totalHeight += distance;
        scrolls++;
        if (totalHeight >= document.body.scrollHeight || scrolls >= maxScrolls) {
          clearInterval(timer);
          window.scrollTo(0, 0);
          resolve();
        }
      }, 150);
    })
  `);
}

function resolveUrl(imageUrl: string | undefined, baseUrl: string): string | undefined {
  if (!imageUrl) return undefined;
  if (imageUrl.startsWith("data:")) return imageUrl;
  if (imageUrl.startsWith("//")) return "https:" + imageUrl;
  if (imageUrl.startsWith("http")) return imageUrl;
  try {
    return new URL(imageUrl, baseUrl).href;
  } catch {
    return imageUrl;
  }
}
