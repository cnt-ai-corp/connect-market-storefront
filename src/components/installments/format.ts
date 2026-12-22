/**
 * Minor units (kopecks) as a decimal string for formatMoney: 4800050 → "48000.50".
 * Digits only, so no floating-point division can shift a kopeck.
 */
export function kopecksToDecimal(minor: number): string {
  const digits = String(minor).padStart(3, "0");
  return `${digits.slice(0, -2)}.${digits.slice(-2)}`;
}

/** A payment date such as "2027-01-05" as "5 января" in the page language. */
export function formatDueDate(value: string, locale: string): string {
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(date);
}
