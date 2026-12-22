// Connect ID users may have no email. The server still needs a non-empty
// address on an order, so these placeholders stand in for one. They are never
// mailed and never shown to the buyer.
const SYNTHETIC_DOMAINS = ["no-email.id.cnt.me", "phone.id.cnt.me"];
const PHONE_ADDRESS = /^\d{7,15}@cnt\.me$/;

export function isSyntheticEmail(email: string | null | undefined): boolean {
  const normalized = email?.trim().toLowerCase() ?? "";
  if (!normalized) return false;
  const domain = normalized.slice(normalized.lastIndexOf("@") + 1);
  return SYNTHETIC_DOMAINS.includes(domain) || PHONE_ADDRESS.test(normalized);
}

export function guestEmail(): string {
  return `guest-${randomId()}@no-email.id.cnt.me`;
}

// crypto.randomUUID exists only in secure contexts (https), so fall back to
// random bytes on plain http.
function randomId(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
}
