"use client";

import { InstallmentQrBlock } from "@cnt-ai/connect-installments";
import { Loader2 } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { use, useEffect, useLayoutEffect, useRef, useState } from "react";
import { DownPaymentNotice } from "@/components/installments/DownPaymentNotice";
import { useCheckout } from "@/contexts/CheckoutContext";
import { confirmPaymentAndCompleteCart } from "@/lib/data/payment";
import { extractBasePath } from "@/lib/utils/path";

const CHECK_FAST_MS = 3_000;
const CHECK_SLOW_MS = 15_000;
/** Checks come every 3 s until this point, then every 15 s. */
const FAST_CHECKS_UNTIL_MS = 120_000;
/** No automatic check starts after this point. */
const CHECKS_END_MS = 600_000;
/** A check that has no answer after this long has stalled. */
const CHECK_STALL_MS = 30_000;
/** While a down payment is awaited, checks come every minute for up to an hour. */
const DOWN_PAYMENT_CHECK_MS = 60_000;
const DOWN_PAYMENT_CHECKS_END_MS = 3_600_000;

type ConfirmResult = Awaited<ReturnType<typeof confirmPaymentAndCompleteCart>>;
type InstallmentInfo = NonNullable<
  Extract<ConfirmResult, { pending: true }>["installment"]
>;
type DownPaymentInfo = NonNullable<
  Extract<ConfirmResult, { pending: true }>["downPayment"]
>;

/** The server may already have acted, so the buyer is asked to wait, not told it failed. */
const UNKNOWN: ConfirmResult = {
  success: false,
  pending: true,
  status: "unknown",
};

interface ConfirmPaymentPageProps {
  params: Promise<{
    id: string;
    country: string;
    locale: string;
  }>;
}

/** The time as HH:MM in the page's language. */
function formatTime(date: Date, locale: string): string {
  return date.toLocaleTimeString(locale, {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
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
 * An installments payment can still be waiting for the buyer's signature, or
 * the answer can be lost. The page checks again every 3 seconds for 2 minutes,
 * then every 15 seconds until 10 minutes, and then shows the buyer how to
 * refresh by hand. While the buyer signs on a phone, the page keeps the QR
 * code on screen for the whole wait.
 */
export default function ConfirmPaymentPage({
  params,
}: ConfirmPaymentPageProps) {
  const { id: cartId, locale } = use(params);
  const t = useTranslations("checkout");
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const basePath = extractBasePath(pathname);
  const { setSummaryContent } = useCheckout();
  const [installmentStatus, setInstallmentStatus] = useState<string | null>(
    null,
  );
  /** The last answer that carried a QR code, with its status. */
  const [known, setKnown] = useState<{
    status: string;
    installment: InstallmentInfo;
  } | null>(null);
  /** The last answer that carried a down payment. */
  const [downPayment, setDownPayment] = useState<DownPaymentInfo | null>(null);
  const [blocked, setBlocked] = useState(false);
  const [checksEnded, setChecksEnded] = useState(false);
  const [lastCheckedAt, setLastCheckedAt] = useState<Date | null>(null);
  // The QR block's refresh button runs the check set up by the effect below.
  const refreshRef = useRef<() => void>(() => undefined);
  // this page has no order summary, so the layout must not wait for one.
  useLayoutEffect(() => {
    setSummaryContent(null);
  }, [setSummaryContent]);

  // The checks read the latest translator, router and base path through this ref,
  // so a new object on each render does not restart them.
  const latest = useRef({ t, router, basePath });
  latest.current = { t, router, basePath };

  // Stripe: ?session={spreeSessionId}
  // Adyen:  ?sessionId={adyenSessionId}&redirectResult=...
  const sessionId = searchParams.get("session");
  const sessionResult = searchParams.get("sessionResult");
  const redirectResult = searchParams.get("redirectResult");
  const adyenSessionId = searchParams.get("sessionId");

  useEffect(() => {
    let active = true;
    let inFlight = false;
    let stalled = false;
    let autoChecks = true;
    let downPaymentKnown = false;
    let scheduled: ReturnType<typeof setTimeout> | undefined;
    let stallTimer: ReturnType<typeof setTimeout> | undefined;
    let checkStartedAt = 0;
    const startedAt = Date.now();
    const mayBeUnknown = Boolean(sessionId) && !redirectResult;

    const blockTimer = setTimeout(() => {
      if (active) setBlocked(true);
    }, FAST_CHECKS_UNTIL_MS);

    const confirm = () =>
      confirmPaymentAndCompleteCart(
        cartId,
        sessionId ?? undefined,
        sessionResult ?? undefined,
        redirectResult ?? undefined,
        adyenSessionId ?? undefined,
      ).catch(
        (): ConfirmResult =>
          mayBeUnknown
            ? UNKNOWN
            : {
                success: false,
                error: latest.current.t("paymentError"),
              },
      );

    async function finish(result: ConfirmResult) {
      const { router: nav, basePath: base } = latest.current;
      if (result.success) {
        // Cache the completed order for the thank-you page. The page still
        // opens when the cache cannot load.
        if (result.order) {
          try {
            const { cacheCompletedOrder } = await import(
              "@/lib/utils/completed-order-cache"
            );
            cacheCompletedOrder(cartId, result.order);
          } catch {
            // The thank-you page loads the order itself.
          }
        }
        nav.replace(`${base}/order-placed/${cartId}`);
        return;
      }
      const errorMessage = encodeURIComponent(
        ("error" in result && result.error) || latest.current.t("paymentError"),
      );
      nav.replace(`${base}/checkout/${cartId}?payment_error=${errorMessage}`);
    }

    function scheduleNext() {
      if (!autoChecks) return;
      const elapsed = Date.now() - startedAt;
      let delay =
        elapsed < FAST_CHECKS_UNTIL_MS ? CHECK_FAST_MS : CHECK_SLOW_MS;
      let endMs = CHECKS_END_MS;
      if (downPaymentKnown) {
        delay = DOWN_PAYMENT_CHECK_MS;
        endMs = DOWN_PAYMENT_CHECKS_END_MS;
      }
      if (elapsed + delay > endMs) {
        autoChecks = false;
        setChecksEnded(true);
        return;
      }
      scheduled = setTimeout(() => {
        scheduled = undefined;
        void check();
      }, delay);
    }

    function handle(result: ConfirmResult) {
      if (!active) return;
      setLastCheckedAt(new Date());
      if (result.success || !("pending" in result)) {
        // The answer is final: no check may start while the page is leaving.
        active = false;
        void finish(result);
        return;
      }
      setInstallmentStatus(result.status);
      if (result.installment) {
        setKnown({ status: result.status, installment: result.installment });
      } else if (result.status !== "unknown") {
        setKnown(null);
      }
      if (result.downPayment) {
        downPaymentKnown = true;
        setDownPayment(result.downPayment);
      } else if (result.status !== "unknown") {
        downPaymentKnown = false;
        setDownPayment(null);
      }
      scheduleNext();
    }

    async function check() {
      if (!active || inFlight) return;
      inFlight = true;
      stalled = false;
      checkStartedAt = Date.now();
      stallTimer = setTimeout(() => {
        // The call has not answered: stop the automatic checks and show the buyer the way on.
        stalled = true;
        autoChecks = false;
        setChecksEnded(true);
        setInstallmentStatus("unknown");
        setLastCheckedAt(new Date());
        if (active) setBlocked(true);
      }, CHECK_STALL_MS);
      const answer = await confirm();
      clearTimeout(stallTimer);
      inFlight = false;
      handle(answer);
    }

    function refresh() {
      if (!active) return;
      if (inFlight) {
        // A stalled call holds the server's queue, so only a reload gets a new one.
        // Timers stop in a background tab, so the elapsed time is checked too.
        if (stalled || Date.now() - checkStartedAt >= CHECK_STALL_MS) {
          window.location.reload();
        }
        return;
      }
      clearTimeout(scheduled);
      scheduled = undefined;
      void check();
    }

    function returnToTab() {
      if (document.visibilityState !== "visible") return;
      refresh();
    }

    refreshRef.current = refresh;
    document.addEventListener("visibilitychange", returnToTab);
    void check();

    return () => {
      active = false;
      clearTimeout(scheduled);
      clearTimeout(stallTimer);
      clearTimeout(blockTimer);
      document.removeEventListener("visibilitychange", returnToTab);
    };
  }, [cartId, sessionId, sessionResult, redirectResult, adyenSessionId]);

  // The QR code is for Russian only, the one language its texts exist in.
  const qr =
    locale === "ru" &&
    known !== null &&
    (known.status === "pending" || known.installment.awaitingCustomer)
      ? known
      : null;

  // The down payment notice comes before the QR code and the blocked view. Russian only.
  if (locale === "ru" && downPayment) {
    return (
      <div className="flex flex-col items-center justify-center py-12 gap-4 px-4">
        <div className="w-full max-w-md">
          <DownPaymentNotice
            downPayment={downPayment}
            onRefresh={() => refreshRef.current()}
            lastCheckedAt={lastCheckedAt}
            offline={installmentStatus === "unknown"}
          />
        </div>
      </div>
    );
  }

  // The QR code stays on screen while the buyer signs, so it is checked before the blocked view.
  if (qr) {
    return (
      <div className="flex flex-col items-center justify-center py-12 gap-4 px-4">
        <div className="w-full max-w-md">
          <InstallmentQrBlock
            state={qr.status === "pending" ? "waiting" : "processing"}
            offline={installmentStatus === "unknown"}
            qrUrl={qr.installment.qrUrl}
            pageUrl={qr.installment.pageUrl}
            onRefresh={() => refreshRef.current()}
          />
        </div>
        {checksEnded && installmentStatus !== "unknown" && (
          <>
            {lastCheckedAt && (
              <p className="text-xs text-gray-500">
                {t("installmentsLastChecked", {
                  time: formatTime(lastCheckedAt, locale),
                })}
              </p>
            )}
            <button
              type="button"
              onClick={() => refreshRef.current()}
              className="min-h-11 rounded-lg border border-gray-300 bg-white px-4 text-sm font-medium text-gray-900 hover:bg-gray-50"
            >
              {t("installmentsRefresh")}
            </button>
          </>
        )}
      </div>
    );
  }

  if (blocked) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-4 px-4 text-center">
        <p className="text-sm text-gray-700">
          {installmentStatus === "unknown"
            ? t("installmentsUnknownOutcome")
            : t("installmentsContinuing")}
        </p>
        {lastCheckedAt && (
          <p className="text-xs text-gray-500">
            {t("installmentsLastChecked", {
              time: formatTime(lastCheckedAt, locale),
            })}
          </p>
        )}
        <Link
          href={`${basePath}/account/orders`}
          className="inline-flex min-h-11 items-center text-sm font-medium text-blue-600 hover:underline"
        >
          {t("installmentsOpenOrders")}
        </Link>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="min-h-11 rounded-lg border border-gray-300 bg-white px-4 text-sm font-medium text-gray-900 hover:bg-gray-50"
        >
          {t("installmentsRefresh")}
        </button>
      </div>
    );
  }

  let waitingText = t("confirmingPayment");
  if (installmentStatus === "unknown") {
    waitingText = t("installmentsChecking");
  } else if (installmentStatus === "pending") {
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
