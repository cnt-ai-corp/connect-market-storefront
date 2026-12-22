/**
 * The return trip of an installments payment. The browser leaves for the
 * installments page, which comes back to /api/installments/return. That route
 * reads this cookie to learn which page the buyer came from.
 *
 * Kept free of server-only imports so the same checks run when the cookie is
 * written and when it is read.
 */

export const INSTALLMENT_RETURN_COOKIE = "installment_return";
export const INSTALLMENT_RETURN_PATH = "/api/installments";
/** The down payment can be awaited for up to 10 days, so the return cookie outlives that. */
export const INSTALLMENT_RETURN_MAX_AGE = 60 * 60 * 24 * 14;

export interface InstallmentReturn {
  country: string;
  locale: string;
  cartId: string;
  sessionId: string;
}

const COUNTRY_PATTERN = /^[a-z]{2}$/;
const LOCALE_PATTERN = /^[a-z]{2}$/;
const CART_ID_PATTERN = /^cart_[A-Za-z0-9]{1,64}$/;
const SESSION_ID_PATTERN = /^ps_[A-Za-z0-9]{1,64}$/;

const SEPARATOR = "|";

function isValidReturn(value: InstallmentReturn): boolean {
  return (
    COUNTRY_PATTERN.test(value.country) &&
    LOCALE_PATTERN.test(value.locale) &&
    CART_ID_PATTERN.test(value.cartId) &&
    SESSION_ID_PATTERN.test(value.sessionId)
  );
}

/** The cookie value, or null when a field has the wrong format. */
export function encodeInstallmentReturn(
  value: InstallmentReturn,
): string | null {
  if (!isValidReturn(value)) return null;
  return [value.country, value.locale, value.cartId, value.sessionId].join(
    SEPARATOR,
  );
}

/** The stored return, or null when the cookie is missing or any field is wrong. */
export function decodeInstallmentReturn(
  cookieValue: string | undefined,
): InstallmentReturn | null {
  if (!cookieValue) return null;
  const parts = cookieValue.split(SEPARATOR);
  if (parts.length !== 4) return null;
  const [country, locale, cartId, sessionId] = parts;
  const value = { country, locale, cartId, sessionId };
  return isValidReturn(value) ? value : null;
}

/** The checkout page the buyer returns to. Relative, so it stays on this site. */
export function installmentReturnPath(value: InstallmentReturn): string {
  return `/${value.country}/${value.locale}/confirm-payment/${value.cartId}?session=${value.sessionId}`;
}

/** Only https links leave the site for the installments page. */
export function isHttpsUrl(value: unknown): value is string {
  if (typeof value !== "string") return false;
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}
