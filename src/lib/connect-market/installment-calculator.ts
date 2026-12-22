/**
 * The installment calculator of the cart or product page: what the first
 * payment and the regular payments will be. The marketplace computes the
 * amounts; this file only checks the answer and renames its fields.
 *
 * Client components may import the types from here. They must not import the
 * functions: the functions run on the server.
 */
import { PROGRAM_CODE_PATTERN } from "./installment-programs";

const REQUEST_TIMEOUT_MS = 4000;
const INTERVALS = ["week", "two_weeks", "month"] as const;

export type InstallmentInterval = (typeof INTERVALS)[number] | null;

export interface CalculatorItem {
  variant_id: string;
  quantity: number;
}

/** Amounts are whole minor units (kopecks). */
export interface InstallmentCalculatorOption {
  program: string;
  title: string;
  downPayment: number;
  installments: number;
  interval: InstallmentInterval;
  regularPayment: number;
  markup: number;
  totalAmount: number;
}

export interface InstallmentCalculation {
  validUntil: string | null;
  options: InstallmentCalculatorOption[];
}

export interface InstallmentCalculatorRequest {
  baseUrl: string;
  publishableKey: string;
}

type Json = Record<string, unknown>;

function object(value: unknown): Json | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Json)
    : null;
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function money(value: unknown): number | null {
  return Number.isSafeInteger(value) && (value as number) >= 0
    ? (value as number)
    : null;
}

function count(value: unknown): number | null {
  return Number.isSafeInteger(value) && (value as number) >= 1
    ? (value as number)
    : null;
}

function interval(value: unknown): InstallmentInterval | undefined {
  if (value === null) return null;
  return INTERVALS.find((item) => item === value);
}

function option(value: unknown): InstallmentCalculatorOption | null {
  const item = object(value);
  if (!item) return null;
  const program =
    typeof item.program === "string" && PROGRAM_CODE_PATTERN.test(item.program)
      ? item.program
      : null;
  const title = text(item.title);
  const downPayment = money(item.down_payment);
  const installments = count(item.installments);
  const regularPayment = money(item.regular_payment);
  const markup = money(item.markup);
  const totalAmount = money(item.total_amount);
  const paymentInterval = interval(item.interval);
  if (
    program === null ||
    title === null ||
    downPayment === null ||
    installments === null ||
    regularPayment === null ||
    markup === null ||
    totalAmount === null ||
    paymentInterval === undefined ||
    markup > totalAmount
  ) {
    return null;
  }
  return {
    program,
    title,
    downPayment,
    installments,
    interval: paymentInterval,
    regularPayment,
    markup,
    totalAmount,
  };
}

/** `undefined` means the value is not a time, so the whole answer is refused. */
function validUntil(value: unknown): string | null | undefined {
  if (value === null) return null;
  if (typeof value === "string" && !Number.isNaN(Date.parse(value))) {
    return value;
  }
  return undefined;
}

/** The checked answer, or null when it is not a usable calculation. */
function calculation(body: unknown): InstallmentCalculation | null {
  const data = object(object(body)?.data);
  if (!data || !Array.isArray(data.options)) return null;
  const until = validUntil(data.valid_until);
  if (until === undefined) return null;
  if (until !== null && Date.parse(until) <= Date.now()) return null;

  const seen = new Set<string>();
  const options: InstallmentCalculatorOption[] = [];
  for (const value of data.options) {
    const parsed = option(value);
    if (parsed === null || seen.has(parsed.program)) continue;
    seen.add(parsed.program);
    options.push(parsed);
  }
  return { validUntil: until, options };
}

/**
 * The calculation for the cart rows, or null when the request failed, the
 * answer is not 2xx or JSON, the options are missing, or validUntil has passed.
 * A broken option is dropped alone.
 */
export async function fetchInstallmentCalculator(
  items: CalculatorItem[],
  request: InstallmentCalculatorRequest,
): Promise<InstallmentCalculation | null> {
  try {
    const response = await fetch(
      `${request.baseUrl}/api/v3/store/connect/installments/calculator`,
      {
        method: "POST",
        cache: "no-store",
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          "X-Spree-Api-Key": request.publishableKey,
        },
        body: JSON.stringify({
          items: items.map(({ variant_id, quantity }) => ({
            variant_id,
            quantity,
          })),
        }),
      },
    );
    if (!response.ok) return null;
    return calculation(await response.json());
  } catch {
    return null;
  }
}
