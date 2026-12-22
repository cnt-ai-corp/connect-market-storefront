"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { InstallmentOption } from "@/components/installments/InstallmentOption";
import type { InstallmentProgram } from "@/lib/connect-market/installment-programs";
import { isHttpsUrl } from "@/lib/connect-market/installments";
import { isDesktop } from "@/lib/utils/desktop";
import { useLoadingStage } from "@/lib/utils/loading-stage";
import { withTimeout } from "@/lib/utils/with-timeout";

export type InstallmentsStartResult =
  | { success: true; redirectUrl: string; waitUrl?: string }
  | { success: false; error: string };

export interface InstallmentsPaymentFormHandle {
  /**
   * Starts the installments payment with the chosen program and opens the
   * provider's page. The argument is ignored: the marketplace server sets the
   * return address.
   */
  confirmPayment: (_returnUrl: string) => Promise<{ error?: string }>;
}

interface InstallmentsPaymentFormProps {
  cartId: string;
  /** The amount due as the API sends it. A change loads the programs again. */
  amount: string | null;
  currency: string;
  onReady: (handle: InstallmentsPaymentFormHandle) => void;
  /** Creates the payment session for the program and remembers the visit. Runs on Place order. */
  onStart: (program: string) => Promise<InstallmentsStartResult>;
}

const RADIO_GROUP = "installment-program";
const LOAD_TIMEOUT_MS = 15_000;
const START_TIMEOUT_MS = 30_000;
const RETRY_CLASS =
  "min-h-11 rounded-lg border border-gray-300 bg-white px-4 text-sm font-medium text-gray-900 hover:bg-gray-50";
/** The result of a call that gave no answer in time. */
const TIMED_OUT = Symbol("timed out");

/**
 * Reads the list from the page's route. Resolves null when the answer is not a
 * list: a failed status, a body that is not JSON, or an aborted request.
 */
async function loadPrograms(
  cartId: string,
  signal: AbortSignal,
): Promise<InstallmentProgram[] | null> {
  try {
    const response = await fetch(
      `/api/installments/programs?cart=${encodeURIComponent(cartId)}`,
      { signal, cache: "no-store" },
    );
    if (!response.ok) return null;
    const body = (await response.json()) as { programs?: unknown };
    return Array.isArray(body.programs)
      ? (body.programs as InstallmentProgram[])
      : null;
  } catch {
    return null;
  }
}

export function InstallmentsPaymentForm({
  cartId,
  amount,
  currency,
  onReady,
  onStart,
}: InstallmentsPaymentFormProps) {
  const t = useTranslations("checkout");
  const [programs, setPrograms] = useState<InstallmentProgram[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [startAttempt, setStartAttempt] = useState(0);
  /** The provider's address, once the page has been asked to open it. */
  const [handOff, setHandOff] = useState<string | null>(null);
  // The handle is made once, so it reads the latest values through refs.
  const programsRef = useRef<InstallmentProgram[] | null>(null);
  const loadFailedRef = useRef(false);
  const selectedRef = useRef<string | null>(null);
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;
  const onStartRef = useRef(onStart);
  onStartRef.current = onStart;

  const loadStage = useLoadingStage(
    programs === null && !loadFailed,
    `${cartId}|${amount}|${attempt}`,
  );
  const startStage = useLoadingStage(
    starting || handOff !== null,
    startAttempt,
  );

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new amount asks the marketplace again
  useEffect(() => {
    let current = true;
    let settled = false;
    const controller = new AbortController();
    programsRef.current = null;
    loadFailedRef.current = false;
    setPrograms(null);
    setLoadFailed(false);

    // The wait ends here even when the request ignores the abort.
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      controller.abort();
      loadFailedRef.current = true;
      setLoadFailed(true);
    }, LOAD_TIMEOUT_MS);

    loadPrograms(cartId, controller.signal).then((list) => {
      if (!current || settled) return;
      settled = true;
      clearTimeout(timer);
      if (list === null) {
        loadFailedRef.current = true;
        setLoadFailed(true);
        return;
      }
      programsRef.current = list;
      const kept = list.find((item) => item.program === selectedRef.current);
      const next = kept?.program ?? list[0]?.program ?? null;
      selectedRef.current = next;
      setSelected(next);
      setPrograms(list);
    });
    return () => {
      current = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [cartId, amount, attempt]);

  useEffect(() => {
    // The result of the start call, with the failure text to show for it.
    const begin = async (
      program: string,
    ): Promise<{ error: string } | { url: string }> => {
      let result: InstallmentsStartResult | typeof TIMED_OUT;
      try {
        result = await withTimeout<InstallmentsStartResult | typeof TIMED_OUT>(
          onStartRef.current(program),
          START_TIMEOUT_MS,
          TIMED_OUT,
        );
      } catch {
        return { error: t("installmentsStartUnknown") };
      }
      if (result === TIMED_OUT) {
        return { error: t("installmentsStartTimeout") };
      }
      if (!result.success) return { error: result.error };
      if (!isHttpsUrl(result.redirectUrl)) {
        return { error: t("installmentsRedirectFailed") };
      }
      // A computer shows the QR code on our page; a phone goes straight to the provider.
      const { waitUrl } = result;
      return {
        url:
          typeof waitUrl === "string" && waitUrl.startsWith("/") && isDesktop()
            ? waitUrl
            : result.redirectUrl,
      };
    };

    onReadyRef.current({
      confirmPayment: async () => {
        if (loadFailedRef.current) {
          return { error: t("installmentsLoadFailed") };
        }
        const list = programsRef.current;
        if (list === null) return { error: t("installmentsLoading") };
        const program = selectedRef.current;
        if (program === null) return { error: t("installmentsNoPrograms") };

        setStartAttempt((count) => count + 1);
        setStarting(true);
        const outcome = await begin(program);
        setStarting(false);
        if ("error" in outcome) return { error: outcome.error };

        setHandOff(outcome.url);
        window.location.assign(outcome.url);
        return {};
      },
    });
  }, [t]);

  // Back from the bfcache: the address and the waiting text no longer apply.
  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      setHandOff(null);
      setStarting(false);
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);

  function choose(value: string) {
    selectedRef.current = value;
    setSelected(value);
  }

  function retry() {
    setAttempt((count) => count + 1);
  }

  const retryButton = (
    <button type="button" onClick={retry} className={RETRY_CLASS}>
      {t("installmentsRetry")}
    </button>
  );
  const slowLoad = loadStage === "slow" || loadStage === "late";
  const slowStart = startStage === "slow" || startStage === "late";

  return (
    <div className="space-y-3 px-4 py-4">
      <p className="text-sm text-gray-600">{t("installmentsDescription")}</p>

      {programs === null && !loadFailed && (
        <div
          aria-busy="true"
          className={
            loadStage === "skeleton"
              ? "min-h-48 animate-pulse motion-reduce:animate-none rounded-xl bg-gray-200"
              : "min-h-48"
          }
        >
          {loadStage === "skeleton" && (
            <p role="status" className="p-4 text-sm text-gray-600">
              {t("installmentsLoading")}
            </p>
          )}
          {slowLoad && (
            <div className="space-y-3 p-4">
              <p role="status" className="text-sm text-gray-600">
                {t("connectionSlow")}
              </p>
              {retryButton}
            </div>
          )}
        </div>
      )}

      {loadFailed && (
        <div className="space-y-3 rounded-xl border border-red-300 bg-red-50 px-4 py-3">
          <p role="alert" className="text-sm text-red-700">
            {t("installmentsLoadFailed")}
          </p>
          {retryButton}
        </div>
      )}

      {programs?.length === 0 && (
        <p className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700">
          {t("installmentsNoPrograms")}
        </p>
      )}

      {programs?.map((item) => (
        <InstallmentOption
          key={item.program}
          program={item.program}
          title={item.title}
          subtitle={item.subtitle}
          example={item.example}
          name={RADIO_GROUP}
          value={item.program}
          checked={selected === item.program}
          onSelect={choose}
          currency={currency}
        />
      ))}

      {starting && startStage === "slow" && (
        <p role="status" className="text-sm text-gray-600">
          {t("connectionSlow")}
        </p>
      )}
      {starting && startStage === "late" && (
        <p role="status" className="text-sm text-gray-600">
          {t("installmentsCheckingResult")}
        </p>
      )}
      {/* The form's container ignores clicks while paying; the link must not. */}
      {handOff !== null && slowStart && (
        <a
          href={handOff}
          className="pointer-events-auto inline-flex min-h-11 items-center rounded-lg border border-gray-300 bg-white px-4 text-sm font-medium text-gray-900 hover:bg-gray-50"
        >
          {t("installmentsContinue")}
        </a>
      )}
    </div>
  );
}
