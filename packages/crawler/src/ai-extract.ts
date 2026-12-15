import type { ExtractedProduct } from "./extract";

const GEMINI_API_URL = "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent";

export async function aiExtractProducts(
  pageText: string,
  imageUrls: string[],
  geminiApiKey: string,
): Promise<ExtractedProduct[]> {
  const imageList = imageUrls.slice(0, 60).map((url, i) => `[IMG_${i}] ${url}`).join("\n");

  const prompt = `You are a product data extractor for an e-commerce catalog tool. Extract ALL products visible on this page.

PAGE TEXT CONTENT:
${pageText.substring(0, 20000)}

IMAGES FOUND ON PAGE:
${imageList}

Instructions:
- Extract EVERY product you can identify from the page text
- Match each product to its most likely image URL from the list above
- Look carefully for prices: they may appear as "Rs.", "Rs", "₹", "INR", "MRP", "$", "€", "£", or plain numbers near product names
- Price formats to recognize: "₹299", "Rs. 1,499", "MRP ₹599", "$29.99", "1499/-", "Price: 299"
- If price has currency symbol, detect the currency (₹/Rs/Rs./INR=INR, $=USD, €=EUR, £=GBP, ¥=JPY)
- If no currency symbol found but prices look Indian (3-5 digit round numbers), assume INR
- If a product has multiple variants, extract as one product with the base price
- Include collection/category if identifiable from context
- For price, return the numeric value only (no symbols). Return null ONLY if truly no price exists on the page

Return ONLY a valid JSON array with no markdown formatting, no backticks, no explanation. Each object must have these fields:
{"name":"string","price":number_or_null,"currency":"string_or_null","description":"string","imageUrl":"full_url_string","productUrl":"full_url_to_product_page_or_null","collection":"string_or_null"}

If no products found, return: []`;

  try {
    const response = await fetch(`${GEMINI_API_URL}?key=${geminiApiKey}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.1,
          maxOutputTokens: 8192,
        },
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      console.error("[ai-extract] Gemini API error:", response.status, errText);
      return [];
    }

    const data = await response.json() as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };

    const text = data.candidates?.[0]?.content?.parts?.[0]?.text || "";

    // Parse JSON from response (handle markdown-wrapped JSON)
    let jsonStr = text.trim();
    if (jsonStr.startsWith("```")) {
      jsonStr = jsonStr.replace(/^```(?:json)?\n?/, "").replace(/\n?```$/, "");
    }

    const jsonMatch = jsonStr.match(/\[[\s\S]*\]/);
    if (!jsonMatch) return [];

    const products = JSON.parse(jsonMatch[0]) as Array<Record<string, unknown>>;

    return products.map((p) => {
      let imageUrl = p.imageUrl ? String(p.imageUrl) : undefined;

      // Resolve [IMG_N] references if LLM used that format
      if (imageUrl) {
        const imgRef = imageUrl.match(/\[?IMG_(\d+)\]?/);
        if (imgRef) {
          const idx = parseInt(imgRef[1]);
          imageUrl = imageUrls[idx] || undefined;
        }
      }

      return {
        name: p.name ? String(p.name) : "",
        price: typeof p.price === "number" ? p.price : p.price ? parseFloat(String(p.price)) : undefined,
        currency: p.currency ? String(p.currency) : undefined,
        description: p.description ? String(p.description) : undefined,
        imageUrl,
        productUrl: p.productUrl ? String(p.productUrl) : undefined,
        collection: p.collection ? String(p.collection) : undefined,
      };
    }).filter((p) => p.name);
  } catch (err) {
    console.error("[ai-extract] error:", err);
    return [];
  }
}
