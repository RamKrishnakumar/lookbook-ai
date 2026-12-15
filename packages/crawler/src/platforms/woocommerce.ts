import * as cheerio from "cheerio";
import type { PlatformAdapter, ExtractedProduct } from "../extract";

export const woocommerceAdapter: PlatformAdapter = {
  name: "woocommerce",

  detect(html: string, _url: string): boolean {
    return (
      html.includes("woocommerce") ||
      html.includes("wc-block") ||
      html.includes("wp-content/plugins/woocommerce")
    );
  },

  extract(html: string, _url: string): ExtractedProduct[] {
    const products: ExtractedProduct[] = [];
    const $ = cheerio.load(html);

    $(".product, .wc-block-grid__product, li.type-product").each((_i, el) => {
      const card = $(el);
      const name =
        card.find(".woocommerce-loop-product__title, h2, .product-title").first().text().trim();
      if (!name) return;

      let imageUrl =
        card.find("img").first().attr("src") ||
        card.find("img").first().attr("data-src");

      if (imageUrl && imageUrl.includes("-150x150")) {
        imageUrl = imageUrl.replace(/-\d+x\d+/, "");
      }

      const priceText =
        card.find(".woocommerce-Price-amount, .price ins .amount, .price .amount").first().text().trim();
      const priceMatch = priceText.match(/[\d,]+\.?\d*/);

      const currencySymbol = card.find(".woocommerce-Price-currencySymbol").first().text().trim();
      const currencyMap: Record<string, string> = { "$": "USD", "€": "EUR", "£": "GBP", "₹": "INR", "¥": "JPY" };

      products.push({
        name,
        price: priceMatch ? parseFloat(priceMatch[0].replace(/,/g, "")) : undefined,
        currency: currencyMap[currencySymbol] || undefined,
        imageUrl,
      });
    });

    return products;
  },
};
