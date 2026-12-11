// No imports: the Playwright tests import this file directly to open the demo tables' QR pages.

/**
 * Fixed QR key for a demo table in the in-browser mock, so its QR URL stays the same across resets.
 * The real API gives every table a random key; these are only for the demo data.
 */
export function demoQrKey(slug: string, code: string): string {
  // FNV-1a over "slug:code", stretched to 32 hex characters (the shape of a real key).
  let out = '';
  for (let round = 0; out.length < 32; round++) {
    let h = 0x811c9dc5 ^ round;
    for (const ch of `${slug}:${code.toUpperCase()}`) {
      h ^= ch.charCodeAt(0);
      h = Math.imul(h, 0x01000193);
    }
    out += (h >>> 0).toString(16).padStart(8, '0');
  }
  return out.slice(0, 32);
}

/** A random key like the API issues, for tables created (or keys rotated) in the mock. */
export function randomQrKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}
