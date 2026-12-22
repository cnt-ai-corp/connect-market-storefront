"use server";

import type { Order, OrderGroup, PaymentSession } from "@spree/sdk";
import { updateTag } from "next/cache";
import { isHttpsUrl } from "@/lib/connect-market/installments";
import {
  cacheTagSuffix,
  getCartOptions,
  getClientForSurface,
  requireCartId,
  type Surface,
} from "@/lib/spree";
import { resolveGatewayId } from "@/lib/utils/payment-gateway";
import { getCart } from "./cart";
import {
  getCompletedOrder,
  resolveSurfaceForCart,
  resolveSurfaceForCartVerified,
} from "./checkout";
import { actionError, actionResult, errorText } from "./utils";

function checkoutTag(surface: Surface): string {
  return `checkout${cacheTagSuffix(surface)}`;
}

function cartTag(surface: Surface): string {
  return `cart${cacheTagSuffix(surface)}`;
}

export async function createCheckoutPaymentSession(
  cartId: string,
  paymentMethodId: string,
  externalData?: Record<string, unknown>,
) {
  return actionResult(async () => {
    const surface = await resolveSurfaceForCart(cartId);
    const options = await getCartOptions(surface);
    const id = await requireCartId(surface);
    const session = await getClientForSurface(
      surface,
    ).carts.paymentSessions.create(
      id,
      {
        payment_method_id: paymentMethodId,
        ...(externalData && { external_data: externalData }),
      },
      options,
    );
    updateTag(checkoutTag(surface));
    return { session };
  }, "createPaymentSession");
}

/**
 * Syncs an existing payment session with the provider (e.g. after the cart
 * total changed). Keeps the provider-side session — and therefore the
 * mounted gateway form — alive, unlike creating a fresh session.
 */
export async function updateCheckoutPaymentSession(
  cartId: string,
  sessionId: string,
  params: { amount?: string; external_data?: Record<string, unknown> } = {},
) {
  return actionResult(async () => {
    const surface = await resolveSurfaceForCart(cartId);
    const options = await getCartOptions(surface);
    const id = await requireCartId(surface);
    const session = await getClientForSurface(
      surface,
    ).carts.paymentSessions.update(id, sessionId, params, options);
    updateTag(checkoutTag(surface));
    return { session };
  }, "updatePaymentSession");
}

/**
 * Creates a direct payment for non-session payment methods
 * (e.g. Check, Cash on Delivery, Bank Transfer).
 */
export async function createDirectPayment(
  cartId: string,
  paymentMethodId: string,
) {
  return actionResult(async () => {
    const surface = await resolveSurfaceForCart(cartId);
    const options = await getCartOptions(surface);
    const id = await requireCartId(surface);
    const payment = await getClientForSurface(surface).carts.payments.create(
      id,
      { payment_method_id: paymentMethodId },
      options,
    );
    updateTag(checkoutTag(surface));
    return { payment };
  }, "createPayment");
}

/** Reads a payment session, e.g. to see whether it is still open after a failed completion. */
export async function getCheckoutPaymentSession(
  cartId: string,
  sessionId: string,
) {
  return actionResult(async () => {
    const surface = await resolveSurfaceForCart(cartId);
    const options = await getCartOptions(surface);
    const id = await requireCartId(surface);
    const session = await getClientForSurface(
      surface,
    ).carts.paymentSessions.get(id, sessionId, options);
    return { session };
  }, "loadPaymentSession");
}

export async function completeCheckoutPaymentSession(
  cartId: string,
  sessionId: string,
  params?: { session_result?: string; external_data?: Record<string, unknown> },
) {
  return actionResult(async () => {
    const surface = await resolveSurfaceForCart(cartId);
    const options = await getCartOptions(surface);
    const id = await requireCartId(surface);
    const session = await getClientForSurface(
      surface,
    ).carts.paymentSessions.complete(id, sessionId, params, options);
    updateTag(checkoutTag(surface));
    return { session };
  }, "completePaymentSession");
}

/**
 * Completes the order. A 403 means the cart was already completed (e.g. by a
 * webhook handler), so it counts as success. A 422 counts as success only when
 * the order exists: it is also how the API refuses a cart that cannot be
 * placed (out of stock, undeliverable), and that refusal must reach the buyer.
 *
 * When the order was already completed (403/422), fetch it from the API
 * so the caller always gets the order data for caching on the thank-you page.
 *
 * A marketplace cart splits across sellers, so completion answers with an
 * OrderGroup rather than a single Order. Both come back untouched — the group
 * is what the customer bought, and taking one order out of it would drop the
 * other sellers' items from the confirmation.
 *
 * Either way the order is fetched so the caller has it to cache for the
 * thank-you page.
 */
export async function completeCheckoutOrder(
  cartId: string,
  knownSurface?: Surface,
) {
  const surface = knownSurface ?? (await resolveSurfaceForCart(cartId));
  try {
    const options = await getCartOptions(surface);
    const order: Order | OrderGroup = await getClientForSurface(
      surface,
    ).carts.complete(cartId, options);
    updateTag(checkoutTag(surface));
    updateTag(cartTag(surface));
    return { success: true as const, order };
  } catch (error: unknown) {
    if (error && typeof error === "object" && "status" in error) {
      const status = (error as { status: number }).status;
      if (status === 403 || status === 422) {
        // Order already completed — try to fetch it so the thank-you page
        // can cache and display it without a second round-trip.
        const completedOrder = await getCompletedOrder(cartId, surface).catch(
          () => null,
        );
        updateTag(checkoutTag(surface));
        updateTag(cartTag(surface));
        if (status === 422 && !completedOrder) {
          return {
            success: false as const,
            error: await errorText(error, "completeOrder"),
          };
        }
        return { success: true as const, order: completedOrder };
      }
    }
    return {
      success: false as const,
      error: await errorText(error, "completeOrder"),
      // A lost connection or a server failure may still have placed the order.
      ...(outcomeUnknown(error) && { unknown: true as const }),
    };
  }
}

/** Installments statuses after which the order is not placed and the cart stays. */
const INSTALLMENT_NOT_PLACED_STATUSES = new Set([
  "failed",
  "canceled",
  "expired",
]);

/** The answer when the server may already have acted, so the buyer must not be told it failed. */
const UNKNOWN_OUTCOME = {
  success: false,
  pending: true,
  status: "unknown",
} as const;

/**
 * A failure that does not say whether the server acted: a network error, a
 * timeout, a 429 or a 5xx.
 */
function outcomeUnknown(error: unknown): boolean {
  if (error instanceof TypeError) return true;
  const { name, status } = (error ?? {}) as {
    name?: unknown;
    status?: unknown;
  };
  return (
    name === "TimeoutError" ||
    name === "AbortError" ||
    status === 429 ||
    (typeof status === "number" && status >= 500)
  );
}

/** A 4xx refusal, which can hide a provider that did not take the request. */
function clientRefusal(error: unknown): boolean {
  const status = (error as { status?: unknown } | null)?.status;
  return typeof status === "number" && status >= 400 && status < 500;
}

/**
 * The QR code of an open installments contract, when the server shows one.
 * The QR address and the page address stay apart: each is used in one place only.
 */
function installmentQr(session: PaymentSession) {
  const data = session.external_data ?? {};
  if (!isHttpsUrl(data.qr_url)) return undefined;
  return {
    qrUrl: data.qr_url,
    pageUrl: isHttpsUrl(data.redirect_url) ? data.redirect_url : undefined,
    awaitingCustomer: data.awaiting_customer === true,
  };
}

/**
 * The first payment the buyer hands to the seller, while the server waits for it.
 * Amounts are whole kopecks. A malformed field hides the whole notice.
 */
function installmentDownPayment(session: PaymentSession):
  | {
      amount: number;
      expiresAt: string | null;
      claimedAt: string | null;
      state: "awaiting" | "not_received";
      pageUrl?: string;
    }
  | undefined {
  const data = session.external_data ?? {};
  const down = data.down_payment;
  if (!down || typeof down !== "object") return undefined;
  const { amount, expires_at, claimed_at, state } = down as Record<
    string,
    unknown
  >;
  const isDate = (value: unknown) =>
    value === null || typeof value === "string";
  if (
    typeof amount !== "number" ||
    !Number.isSafeInteger(amount) ||
    amount <= 0 ||
    !isDate(expires_at) ||
    !isDate(claimed_at)
  ) {
    return undefined;
  }
  return {
    amount,
    expiresAt: expires_at,
    claimedAt: claimed_at,
    // An unknown or empty state is treated as still awaiting the payment.
    state: state === "not_received" ? "not_received" : "awaiting",
    pageUrl: isHttpsUrl(data.redirect_url) ? data.redirect_url : undefined,
  };
}

/**
 * Confirms payment and completes the order after returning from an offsite
 * payment gateway (e.g. CashApp, 3D Secure).
 *
 * With a payment session and no redirect result, a lost or refused answer is
 * reported as `unknown`: the server may have taken the payment, so the buyer
 * is asked to wait, not told it failed.
 */
export async function confirmPaymentAndCompleteCart(
  cartId: string,
  sessionId?: string,
  sessionResult?: string,
  redirectResult?: string,
  adyenSessionId?: string,
): Promise<
  | { success: true; order: unknown }
  | { success: false; error: string }
  | {
      success: false;
      pending: true;
      status: string;
      installment?: {
        qrUrl?: string;
        pageUrl?: string;
        awaitingCustomer: boolean;
      };
      downPayment?: {
        amount: number;
        expiresAt: string | null;
        claimedAt: string | null;
        state: "awaiting" | "not_received";
        pageUrl?: string;
      };
    }
> {
  const mayBeUnknown = Boolean(sessionId) && !redirectResult;
  // Cookies may have been cleared during the offsite redirect, so verify the
  // surface against the cart's own channel rather than trusting the cookie.
  const verifiedSurface = await resolveSurfaceForCartVerified(cartId);
  if (verifiedSurface === "unverified") {
    if (mayBeUnknown) return UNKNOWN_OUTCOME;
    // The wholesale check couldn't run to completion (transient fetch/channel
    // failure). Fail closed rather than defaulting to DTC: completing a
    // possibly-wholesale checkout through the DTC client, or reporting success
    // for a cart we couldn't fetch, would be worse than asking the caller to
    // retry once the backend recovers.
    return {
      success: false,
      error: await actionError("orderNotConfirmedYet"),
    };
  }
  const surface = verifiedSurface;
  try {
    const cart = await getCart(cartId, surface);
    if (!cart) {
      // Cart not found — the order may already be completed (e.g. by webhook).
      // Try fetching it as a completed order before giving up.
      const completedOrder = await getCompletedOrder(cartId, surface).catch(
        () => null,
      );
      if (completedOrder || !mayBeUnknown) {
        return { success: true, order: completedOrder };
      }
      return UNKNOWN_OUTCOME;
    }

    if (cart.current_step === "complete") {
      return { success: true, order: cart };
    }

    // Set when the installments contract is signed; a failed order after that is not a payment error.
    let installmentsSigned = false;

    if (sessionId) {
      const options = await getCartOptions(surface);
      const id = await requireCartId(surface);
      const client = getClientForSurface(surface);
      let completeResult: PaymentSession;
      try {
        completeResult = await client.carts.paymentSessions.complete(
          id,
          sessionId,
          sessionResult ? { session_result: sessionResult } : undefined,
          options,
        );
      } catch (error) {
        if (!mayBeUnknown) throw error;
        if (outcomeUnknown(error)) return UNKNOWN_OUTCOME;
        if (!clientRefusal(error)) throw error;
        // A refusal can come from an installments server that is down, while the
        // buyer is already signing. Read the session to find out.
        let openSession: PaymentSession;
        try {
          openSession = await client.carts.paymentSessions.get(
            id,
            sessionId,
            options,
          );
        } catch (readError) {
          if (outcomeUnknown(readError)) return UNKNOWN_OUTCOME;
          throw error;
        }
        const installmentsOpen =
          resolveGatewayId(openSession.payment_method?.type ?? "") ===
            "installments" &&
          !INSTALLMENT_NOT_PLACED_STATUSES.has(openSession.status);
        if (!installmentsOpen) throw error;
        return UNKNOWN_OUTCOME;
      }
      if (
        resolveGatewayId(completeResult.payment_method?.type ?? "") ===
        "installments"
      ) {
        // The buyer may still be signing. Only a settled "completed" goes on
        // to the order; an unknown status counts as still in progress.
        if (completeResult.status !== "completed") {
          if (INSTALLMENT_NOT_PLACED_STATUSES.has(completeResult.status)) {
            return {
              success: false,
              error: await actionError("installmentsNotPlaced"),
            };
          }
          const installment = installmentQr(completeResult);
          const downPayment = installmentDownPayment(completeResult);
          return {
            success: false,
            pending: true,
            status: completeResult.status,
            ...(installment && { installment }),
            ...(downPayment && { downPayment }),
          };
        }
        installmentsSigned = true;
      } else if (completeResult.status === "failed") {
        return {
          success: false,
          error: await actionError("paymentNotSuccessful"),
        };
      }
    } else if (redirectResult) {
      // Adyen redirect flow: redirectResult is appended by Adyen to the return URL.
      // Pass it to the backend which resolves the session and processes the redirect.
      const options = await getCartOptions(surface);
      const id = await requireCartId(surface);
      const completeResult = await getClientForSurface(
        surface,
      ).carts.paymentSessions.complete(
        id,
        adyenSessionId ?? "",
        {
          external_data: {
            redirect_result: redirectResult,
          },
        },
        options,
      );
      if (completeResult.status === "failed") {
        return {
          success: false,
          error: await actionError("paymentNotSuccessful"),
        };
      }
    }

    // Pass the verified surface so completion doesn't re-resolve from the
    // (possibly cleared) cookie.
    const result = await completeCheckoutOrder(cartId, surface);
    if (result.success) {
      return { success: true, order: result.order };
    }
    // The installments contract is signed, so the buyer must not be told it failed.
    if (mayBeUnknown && (result.unknown || installmentsSigned)) {
      return UNKNOWN_OUTCOME;
    }
    return { success: false, error: result.error };
  } catch (error) {
    if (mayBeUnknown && outcomeUnknown(error)) return UNKNOWN_OUTCOME;
    return {
      success: false,
      error: await errorText(error, "confirmPayment"),
    };
  }
}
