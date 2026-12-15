import { lookup } from "node:dns/promises";
import { URL } from "node:url";

const BLOCKED_RANGES = [
  /^127\./, /^10\./, /^172\.(1[6-9]|2\d|3[01])\./, /^192\.168\./,
  /^0\./, /^169\.254\./, /^::1$/, /^fc00:/, /^fe80:/,
  /^100\.(6[4-9]|[7-9]\d|1[0-2]\d|127)\./, // CGN
];

const BLOCKED_HOSTS = [
  "metadata.google.internal",
  "169.254.169.254",
  "metadata.google.com",
  "localhost",
];

export async function validateUrl(
  url: string,
): Promise<{ safe: boolean; error?: string }> {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return { safe: false, error: "Invalid URL" };
  }

  if (!["http:", "https:"].includes(parsed.protocol)) {
    return { safe: false, error: "Only HTTP/HTTPS allowed" };
  }

  const hostname = parsed.hostname.toLowerCase();

  if (BLOCKED_HOSTS.includes(hostname)) {
    return { safe: false, error: "Blocked host" };
  }

  try {
    const { address } = await lookup(hostname);
    for (const pattern of BLOCKED_RANGES) {
      if (pattern.test(address)) {
        return { safe: false, error: "Private/internal IP blocked" };
      }
    }
  } catch {
    return { safe: false, error: "DNS resolution failed" };
  }

  return { safe: true };
}
