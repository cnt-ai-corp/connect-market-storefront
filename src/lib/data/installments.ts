"use server";

import { cookies } from "next/headers";
import {
  fetchInstallmentPrograms,
  fetchOrderInstallment,
  type InstallmentOrderSummary,
  type InstallmentProgram,
  PROGRAM_CODE_PATTERN,
} from "@/lib/connect-market/installment-programs";
import {
  encodeInstallmentReturn,
  INSTALLMENT_RETURN_COOKIE,
  INSTALLMENT_RETURN_MAX_AGE,
  INSTALLMENT_RETURN_PATH,
  installmentReturnPath,
  isHttpsUrl,
} from "@/lib/connect-market/installments";
import { getCartOptions, getConfig, getLocaleOptions } from "@/lib/spree";
import { resolveSurfaceForCart } from "./checkout";
import { createCheckoutPaymentSession } from "./payment";
import { actionError } from "./utils";

/**
 * The installment programs the cart can be paid with. Wholesale carts have
 * none, so they get an empty list. `null` means the programs could not be read;
 * the other payment methods still work.
 */
export async function listInstallmentPrograms(
  cartId: string,
): Promise<InstallmentProgram[] | null> {
  try {
    const surface = await resolveSurfaceForCart(cartId);
    if (surface !== "dtc") return [];
    const options = await getCartOptions(surface);
    const { baseUrl, publishableKey } = getConfig();
    return await fetchInstallmentPrograms(cartId, {
      baseUrl,
      publishableKey,
      spreeToken: options.spreeToken,
      token: options.token,
    });
  } catch {
    return null;
  }
}

/** The installment summary of a placed order, or null when there is none. */
export async function getOrderInstallment(
  orderId: string,
): Promise<InstallmentOrderSummary | null> {
  try {
    const options = await getCartOptions();
    const { baseUrl, publishableKey } = getConfig();
    return await fetchOrderInstallment(orderId, {
      baseUrl,
      publishableKey,
      spreeToken: options.spreeToken,
      token: options.token,
    });
  } catch {
    return null;
  }
}

/**
 * Starts an installments payment when the buyer presses Place order: creates
 * the payment session for the chosen program, remembers this visit in a
 * cookie, and returns the installments page the browser must open. The session
 * is created only here, never when the method is selected, so browsing does
 * not hold the product.
 */
export async function startInstallmentsPayment(
  cartId: string,
  paymentMethodId: string,
  program: string,
): Promise<
  | { success: true; redirectUrl: string; waitUrl?: string }
  | { success: false; error: string }
> {
  if (typeof program !== "string" || !PROGRAM_CODE_PATTERN.test(program)) {
    return {
      success: false,
      error: await actionError("installmentsUnavailable"),
    };
  }

  const created = await createCheckoutPaymentSession(cartId, paymentMethodId, {
    program,
  });
  if (!created.success) return { success: false, error: created.error };

  const redirectUrl = created.session.external_data?.redirect_url;
  if (!isHttpsUrl(redirectUrl)) {
    return {
      success: false,
      error: await actionError("installmentsUnavailable"),
    };
  }

  const { country, locale } = await getLocaleOptions();
  const cookieValue = encodeInstallmentReturn({
    country: country ?? "",
    locale: locale ?? "",
    cartId,
    sessionId: created.session.id,
  });
  if (!cookieValue) {
    return {
      success: false,
      error: await actionError("installmentsUnavailable"),
    };
  }

  const store = await cookies();
  store.set(INSTALLMENT_RETURN_COOKIE, cookieValue, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: INSTALLMENT_RETURN_PATH,
    maxAge: INSTALLMENT_RETURN_MAX_AGE,
  });

  // The QR page is for Russian only: its texts exist in Russian alone.
  const waitUrl =
    locale === "ru" && isHttpsUrl(created.session.external_data?.qr_url)
      ? installmentReturnPath({
          country: country ?? "",
          locale,
          cartId,
          sessionId: created.session.id,
        })
      : undefined;

  return { success: true, redirectUrl, ...(waitUrl && { waitUrl }) };
}
