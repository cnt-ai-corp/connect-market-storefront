import { useEffect, useRef, useState } from "react";
import type {
  CalculatorItem,
  InstallmentCalculation,
} from "@/lib/connect-market/installment-calculator";

const ENDPOINT = "/api/installments/calculator";
const DEBOUNCE_MS = 300;
const REQUEST_TIMEOUT_MS = 15000;

/** The answer as the page uses it: null for a failed or empty answer. */
function usable(value: unknown): InstallmentCalculation | null {
  if (typeof value !== "object" || value === null) return null;
  const { options, validUntil } = value as Partial<InstallmentCalculation>;
  if (!Array.isArray(options) || options.length === 0) return null;
  return { validUntil: validUntil ?? null, options };
}

/**
 * The installment amounts for the rows. The request waits 300 ms after the
 * last change; an older request is cancelled and its late answer ignored.
 * Changed rows clear the old amounts at once. A calculation whose validUntil
 * has passed is asked again when the tab becomes visible.
 */
export function useInstallmentCalculator(
  items: CalculatorItem[],
  enabled: boolean,
): InstallmentCalculation | null {
  const body = JSON.stringify({
    items: items.map(({ variant_id, quantity }) => ({ variant_id, quantity })),
  });
  const hasItems = items.length > 0;
  const [result, setResult] = useState<InstallmentCalculation | null>(null);
  const [refresh, setRefresh] = useState(0);
  const resultRef = useRef(result);

  useEffect(() => {
    resultRef.current = result;
  }, [result]);

  // `refresh` is not read here on purpose: changing it runs the request again when the tab returns.
  // biome-ignore lint/correctness/useExhaustiveDependencies: see the comment above
  useEffect(() => {
    setResult(null);
    if (!enabled || !hasItems) return;

    let cancelled = false;
    let controller: AbortController | null = null;
    let timeout: ReturnType<typeof setTimeout> | null = null;
    const timer = setTimeout(() => {
      controller = new AbortController();
      timeout = setTimeout(() => controller?.abort(), REQUEST_TIMEOUT_MS);
      fetch(ENDPOINT, {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body,
        signal: controller.signal,
      })
        .then((response) => (response.ok ? response.json() : null))
        .then((json: unknown) => {
          if (!cancelled) setResult(usable(json));
        })
        .catch(() => {
          if (!cancelled) setResult(null);
        })
        .finally(() => {
          if (timeout !== null) clearTimeout(timeout);
        });
    }, DEBOUNCE_MS);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      if (timeout !== null) clearTimeout(timeout);
      controller?.abort();
    };
  }, [body, enabled, hasItems, refresh]);

  useEffect(() => {
    function onVisible() {
      const validUntil = resultRef.current?.validUntil;
      if (
        document.visibilityState === "visible" &&
        validUntil &&
        Date.parse(validUntil) <= Date.now()
      ) {
        setRefresh((count) => count + 1);
      }
    }
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);

  return result;
}
