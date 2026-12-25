const EXTERNAL_PROTOCOLS = new Set(['http:', 'https:', 'mailto:', 'tel:']);

/** Accept only URLs that are safe to hand to the operating system. */
export function normalizeExternalUrl(
  raw: string | null | undefined,
  base?: string,
): string | null {
  if (!raw) return null;
  const value = raw.trim();
  if (!value) return null;
  try {
    const parsed = new URL(value, base);
    if (!EXTERNAL_PROTOCOLS.has(parsed.protocol)) return null;
    return parsed.href;
  } catch {
    return null;
  }
}
