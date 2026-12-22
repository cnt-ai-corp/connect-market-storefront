/**
 * Installment programs and an order's installment summary, read from the
 * marketplace. This file is the only place where the marketplace's snake_case
 * answer becomes the camelCase shape the screens use. Screens get the result
 * already converted from a server action, so they never convert it again.
 *
 * Client components may import the types from here. They must not import the
 * functions: the functions read cookies and server configuration.
 */

/** A program code such as `bnpl`. The storefront keeps no list of allowed codes. */
export const PROGRAM_CODE_PATTERN = /^[a-z_]{1,20}$/;

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const REQUEST_TIMEOUT_MS = 4000;

/** Amounts are whole minor units (kopecks). */
export interface InstallmentPayment {
  n: number;
  dueDate: string;
  amount: number;
}

export interface InstallmentProgram {
  program: string;
  title: string;
  subtitle: string;
  example: {
    planTitle: string;
    downPayment: number;
    markup: number;
    /** Includes the markup. */
    totalAmount: number;
    schedule: InstallmentPayment[];
  };
}

export interface InstallmentOrderSummary {
  partnerTitle: string;
  program: string;
  planTitle: string;
  downPayment: number;
  markup: number;
  regularPayment: number;
  lastDueDate: string;
  totalAmount: number;
  schedule: InstallmentPayment[];
}

export interface InstallmentRequest {
  baseUrl: string;
  publishableKey: string;
  /** The guest cart token. */
  spreeToken?: string;
  /** The signed-in customer's access token. */
  token?: string;
}

type Json = Record<string, unknown>;

function object(value: unknown): Json | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Json)
    : null;
}

function text(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

function integer(value: unknown): number | null {
  return Number.isSafeInteger(value) ? (value as number) : null;
}

function money(value: unknown): number | null {
  const amount = integer(value);
  return amount !== null && amount >= 0 ? amount : null;
}

function date(value: unknown): string | null {
  return typeof value === "string" && DATE_PATTERN.test(value) ? value : null;
}

function code(value: unknown): string | null {
  return typeof value === "string" && PROGRAM_CODE_PATTERN.test(value)
    ? value
    : null;
}

function payment(value: unknown): InstallmentPayment | null {
  const item = object(value);
  if (!item) return null;
  const n = integer(item.n);
  const dueDate = date(item.due_date);
  const amount = money(item.amount);
  if (n === null || dueDate === null || amount === null) return null;
  return { n, dueDate, amount };
}

/** A schedule with a payment that is broken, or no payments at all, is refused. */
function schedule(value: unknown): InstallmentPayment[] | null {
  if (!Array.isArray(value) || value.length === 0) return null;
  const payments = value.map(payment);
  return payments.every((item): item is InstallmentPayment => item !== null)
    ? payments
    : null;
}

function toProgram(value: unknown): InstallmentProgram | null {
  const item = object(value);
  const example = object(item?.example);
  if (!item || !example) return null;
  const program = code(item.program);
  const title = text(item.title);
  const subtitle = text(item.subtitle);
  const planTitle = text(example.plan_title);
  const downPayment = money(example.down_payment);
  const markup = money(example.markup);
  const totalAmount = money(example.total_amount);
  const payments = schedule(example.schedule);
  if (
    program === null ||
    title === null ||
    subtitle === null ||
    planTitle === null ||
    downPayment === null ||
    markup === null ||
    totalAmount === null ||
    payments === null ||
    markup > totalAmount
  ) {
    return null;
  }
  return {
    program,
    title,
    subtitle,
    example: {
      planTitle,
      downPayment,
      markup,
      totalAmount,
      schedule: payments,
    },
  };
}

function toSummary(value: unknown): InstallmentOrderSummary | null {
  const item = object(value);
  if (!item) return null;
  const program = code(item.program);
  const partnerTitle = text(item.partner_title);
  const planTitle = text(item.plan_title);
  const downPayment = money(item.down_payment);
  const markup = money(item.markup);
  const regularPayment = money(item.regular_payment);
  const lastDueDate = date(item.last_due_date);
  const totalAmount = money(item.total_amount);
  const payments = schedule(item.schedule);
  if (
    program === null ||
    partnerTitle === null ||
    planTitle === null ||
    downPayment === null ||
    markup === null ||
    regularPayment === null ||
    lastDueDate === null ||
    totalAmount === null ||
    payments === null ||
    markup > totalAmount
  ) {
    return null;
  }
  return {
    partnerTitle,
    program,
    planTitle,
    downPayment,
    markup,
    regularPayment,
    lastDueDate,
    totalAmount,
    schedule: payments,
  };
}

/** The parsed body, or null for an error answer or a non-JSON body. Never throws on a bad status. */
async function getJson(
  path: string,
  request: InstallmentRequest,
): Promise<unknown> {
  const response = await fetch(`${request.baseUrl}${path}`, {
    method: "GET",
    cache: "no-store",
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    headers: {
      Accept: "application/json",
      "X-Spree-Api-Key": request.publishableKey,
      ...(request.spreeToken ? { "x-spree-token": request.spreeToken } : {}),
      ...(request.token ? { Authorization: `Bearer ${request.token}` } : {}),
    },
  });
  if (!response.ok) return null;
  return response.json();
}

/**
 * The programs the cart can be paid with. `null` means the request failed: a
 * network error, a timeout, a status other than 2xx or a wrong shape. An empty
 * list means the marketplace answered with no usable program. A broken program
 * is dropped alone.
 */
export async function fetchInstallmentPrograms(
  cartId: string,
  request: InstallmentRequest,
): Promise<InstallmentProgram[] | null> {
  try {
    const body = await getJson(
      `/api/v3/store/connect/carts/${encodeURIComponent(cartId)}/installment_programs`,
      request,
    );
    const list = object(body)?.data;
    if (!Array.isArray(list)) return null;
    return list
      .map(toProgram)
      .filter((item): item is InstallmentProgram => item !== null);
  } catch {
    return null;
  }
}

/** The installment summary of an order, or null when there is none or the answer is wrong. */
export async function fetchOrderInstallment(
  orderId: string,
  request: InstallmentRequest,
): Promise<InstallmentOrderSummary | null> {
  try {
    const body = await getJson(
      `/api/v3/store/connect/orders/${encodeURIComponent(orderId)}/installment`,
      request,
    );
    const data = object(object(body)?.data);
    return data ? toSummary(data.summary) : null;
  } catch {
    return null;
  }
}
