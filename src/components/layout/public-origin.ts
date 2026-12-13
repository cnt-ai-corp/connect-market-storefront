/**
 * The origin of the Spree host that browsers may contact, used for preconnect
 * hints. SPREE_API_URL can be an internal address (e.g. `http://web:3000`), so
 * only a well-formed https URL is returned. Images win over the API URL, the
 * same order next.config.ts uses.
 */
export function getPublicSpreeOrigin(
  env: Record<string, string | undefined> = process.env,
): string | undefined {
  const raw = env.SPREE_IMAGES_URL?.trim() || env.SPREE_API_URL?.trim();
  if (!raw) return undefined;

  try {
    const url = new URL(raw);
    return url.protocol === "https:" ? url.origin : undefined;
  } catch {
    return undefined;
  }
}
