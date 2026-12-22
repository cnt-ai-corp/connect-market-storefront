import type { NextRequest } from "next/server";
import {
  type CalculatorItem,
  fetchInstallmentCalculator,
} from "@/lib/connect-market/installment-calculator";
import { getConfig } from "@/lib/spree";

const NO_STORE = { "Cache-Control": "private, no-store" };
const MAX_BODY_BYTES = 20 * 1024;
const MAX_ITEMS = 50;
const MAX_QUANTITY = 99;
const VARIANT_ID_PATTERN = /^variant_[A-Za-z0-9]{1,64}$/;

/** The cart rows, with only the two fields the marketplace needs; `null` when any row is wrong. */
function rows(value: unknown): CalculatorItem[] | null {
  if (!Array.isArray(value) || value.length < 1 || value.length > MAX_ITEMS) {
    return null;
  }
  const items: CalculatorItem[] = [];
  for (const row of value) {
    if (typeof row !== "object" || row === null || Array.isArray(row)) {
      return null;
    }
    const { variant_id, quantity } = row as Record<string, unknown>;
    if (
      typeof variant_id !== "string" ||
      !VARIANT_ID_PATTERN.test(variant_id)
    ) {
      return null;
    }
    if (
      !Number.isSafeInteger(quantity) ||
      (quantity as number) < 1 ||
      (quantity as number) > MAX_QUANTITY
    ) {
      return null;
    }
    items.push({ variant_id, quantity: quantity as number });
  }
  return items;
}

/**
 * The installment calculation of the cart rows sent by the product or cart
 * page. The amounts come only from the marketplace. A failed read answers 503
 * with no body, so the page shows nothing and the rest of the page still works.
 */
export async function POST(request: NextRequest): Promise<Response> {
  if (request.headers.get("sec-fetch-site") !== "same-origin") {
    return new Response(null, { status: 403, headers: NO_STORE });
  }

  const raw = await request.text();
  if (new TextEncoder().encode(raw).length > MAX_BODY_BYTES) {
    return new Response(null, { status: 400, headers: NO_STORE });
  }

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return new Response(null, { status: 400, headers: NO_STORE });
  }
  const list =
    typeof body === "object" && body !== null && !Array.isArray(body)
      ? (body as Record<string, unknown>).items
      : undefined;
  const items = rows(list);
  if (items === null) {
    return new Response(null, { status: 400, headers: NO_STORE });
  }

  const { baseUrl, publishableKey } = getConfig();
  const calculation = await fetchInstallmentCalculator(items, {
    baseUrl,
    publishableKey,
  });
  if (calculation === null) {
    return new Response(null, { status: 503, headers: NO_STORE });
  }
  return Response.json(calculation, { headers: NO_STORE });
}
