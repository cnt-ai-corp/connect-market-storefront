"use server";

import { cookies } from "next/headers";
import {
  encodeInstallmentReturn,
  INSTALLMENT_RETURN_COOKIE,
  INSTALLMENT_RETURN_MAX_AGE,
  INSTALLMENT_RETURN_PATH,
  isHttpsUrl,
} from "@/lib/connect-market/installments";
import { getLocaleOptions } from "@/lib/spree";
import { createCheckoutPaymentSession } from "./payment";
import { actionError } from "./utils";

/**
 * Starts an installments payment when the buyer presses Place order: creates
 * the payment session, remembers this visit in a cookie, and returns the
 * installments page the browser must open. The session is created only here,
 * never when the method is selected, so browsing does not hold the product.
 */
export async function startInstallmentsPayment(
  cartId: string,
  paymentMethodId: string,
): Promise<
  { success: true; redirectUrl: string } | { success: false; error: string }
> {
  const created = await createCheckoutPaymentSession(cartId, paymentMethodId);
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

  return { success: true, redirectUrl };
}
