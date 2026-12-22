"use client";

import { Loader2 } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { use, useEffect, useRef, useState } from "react";
import { confirmPaymentAndCompleteCart } from "@/lib/data/payment";
import { extractBasePath } from "@/lib/utils/path";

const INSTALLMENT_CHECK_INTERVAL_MS = 3_000;
const INSTALLMENT_CHECK_TIMEOUT_MS = 120_000;

interface ConfirmPaymentPageProps {
  params: Promise<{
    id: string;
    country: string;
    locale: string;
  }>;
}

/**
 * Intermediate page that offsite payment gateways redirect to.
 *
 * When a customer returns from an offsite gateway (e.g. Stripe 3D Secure,
 * Adyen Klarna/iDEAL), the payment webhook may not have arrived yet. This page:
 * 1. Tries to complete the payment session (tells Spree to check with the provider)
 * 2. If successful, completes the order and redirects to order-placed
 * 3. If failed, redirects back to checkout with an error
 *
 * An installments payment can still be waiting for the buyer's signature. The
 * page checks again every 3 seconds for up to 2 minutes, then tells the buyer
 * that the order will appear in their account.
 */
export default function ConfirmPaymentPage({
  params,
}: ConfirmPaymentPageProps) {
  const { id: cartId } = use(params);
  const t = useTranslations("checkout");
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const basePath = extractBasePath(pathname);
  const attemptedRef = useRef(false);
  // Set on every mount, so a re-mount under StrictMode restarts the checks.
  const mountedRef = useRef(false);
  const [installmentStatus, setInstallmentStatus] = useState<string | null>(
    null,
  );
  const [installmentTimedOut, setInstallmentTimedOut] = useState(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (attemptedRef.current) return;
    attemptedRef.current = true;

    // Stripe: ?session={spreeSessionId}
    // Adyen:  ?sessionId={adyenSessionId}&redirectResult=...
    const sessionId = searchParams.get("session");
    const sessionResult = searchParams.get("sessionResult");
    const redirectResult = searchParams.get("redirectResult");
    const adyenSessionId = searchParams.get("sessionId");

    const confirm = () =>
      confirmPaymentAndCompleteCart(
        cartId,
        sessionId ?? undefined,
        sessionResult ?? undefined,
        redirectResult ?? undefined,
        adyenSessionId ?? undefined,
      );

    async function confirmAndRedirect() {
      const startedAt = Date.now();
      let result = await confirm();

      while (!result.success && "pending" in result) {
        if (!mountedRef.current) return;
        if (Date.now() - startedAt >= INSTALLMENT_CHECK_TIMEOUT_MS) {
          setInstallmentTimedOut(true);
          return;
        }
        setInstallmentStatus(result.status);
        await new Promise((resolve) =>
          setTimeout(resolve, INSTALLMENT_CHECK_INTERVAL_MS),
        );
        if (!mountedRef.current) return;
        result = await confirm();
      }

      if (result.success) {
        // Cache the completed order for the thank-you page
        if (result.order) {
          const { cacheCompletedOrder } = await import(
            "@/lib/utils/completed-order-cache"
          );
          cacheCompletedOrder(cartId, result.order);
        }

        router.replace(`${basePath}/order-placed/${cartId}`);
      } else {
        const errorMessage = encodeURIComponent(
          ("error" in result && result.error) || t("paymentError"),
        );
        router.replace(
          `${basePath}/checkout/${cartId}?payment_error=${errorMessage}`,
        );
      }
    }

    confirmAndRedirect();
  }, [cartId, searchParams, basePath, router, t]);

  if (installmentTimedOut) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-4 px-4 text-center">
        <p className="text-sm text-gray-700">{t("installmentsContinuing")}</p>
        <Link
          href={`${basePath}/account/orders`}
          className="text-sm font-medium text-blue-600 hover:underline"
        >
          {t("installmentsOpenOrders")}
        </Link>
      </div>
    );
  }

  let waitingText = t("confirmingPayment");
  if (installmentStatus === "pending") {
    waitingText = t("installmentsWaitingSignature");
  } else if (installmentStatus !== null) {
    waitingText = t("installmentsSigned");
  }

  return (
    <div className="flex flex-col items-center justify-center py-20 gap-4">
      <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
      <p className="text-sm text-gray-500">{waitingText}</p>
    </div>
  );
}
