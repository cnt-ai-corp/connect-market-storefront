const DESKTOP_QUERY =
  "(hover: hover) and (pointer: fine) and (min-width: 1024px)";

/** True for a mouse-driven screen wide enough to show a QR code to scan with a phone. */
export function isDesktop(): boolean {
  if (
    typeof window === "undefined" ||
    typeof window.matchMedia !== "function"
  ) {
    return false;
  }
  return window.matchMedia(DESKTOP_QUERY).matches;
}
