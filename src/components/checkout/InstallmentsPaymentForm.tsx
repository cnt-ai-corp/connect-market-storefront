"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { InstallmentOption } from "@/components/installments/InstallmentOption";
import type { InstallmentProgram } from "@/lib/connect-market/installment-programs";
import { isHttpsUrl } from "@/lib/connect-market/installments";
import { listInstallmentPrograms } from "@/lib/data/installments";
import { withTimeout } from "@/lib/utils/with-timeout";

export type InstallmentsStartResult =
  | { success: true; redirectUrl: string }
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
const LOAD_TIMEOUT_MS = 30_000;
const START_TIMEOUT_MS = 30_000;
/** The result of a call that gave no answer in time. */
const TIMED_OUT = Symbol("timed out");

export function InstallmentsPaymentForm({
  cartId,
  amount,
  currency,
  onReady,
  onStart,
}: InstallmentsPaymentFormProps) {
  const t = useTranslations("checkout");
  const [programs, setPrograms] = useState<InstallmentProgram[] | null>(null);
  const [loadError, setLoadError] = useState<"failed" | "timeout" | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  // The handle is made once, so it reads the latest values through refs.
  const programsRef = useRef<InstallmentProgram[] | null>(null);
  const loadFailedRef = useRef(false);
  const selectedRef = useRef<string | null>(null);
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;
  const onStartRef = useRef(onStart);
  onStartRef.current = onStart;

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new amount asks the marketplace again
  useEffect(() => {
    let current = true;
    programsRef.current = null;
    loadFailedRef.current = false;
    setPrograms(null);
    setLoadError(null);
    const request = listInstallmentPrograms(cartId).catch(() => null);
    withTimeout<InstallmentProgram[] | null | typeof TIMED_OUT>(
      request,
      LOAD_TIMEOUT_MS,
      TIMED_OUT,
    ).then((list) => {
      // An answer to an earlier amount arrives after a newer one: drop it.
      if (!current) return;
      if (list === null || list === TIMED_OUT) {
        loadFailedRef.current = true;
        setLoadError(list === TIMED_OUT ? "timeout" : "failed");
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
    };
  }, [cartId, amount, attempt]);

  useEffect(() => {
    onReadyRef.current({
      confirmPayment: async () => {
        if (loadFailedRef.current) {
          return { error: t("installmentsLoadFailed") };
        }
        const list = programsRef.current;
        if (list === null) return { error: t("installmentsLoading") };
        const program = selectedRef.current;
        if (program === null) return { error: t("installmentsNoPrograms") };
        let result: InstallmentsStartResult | typeof TIMED_OUT;
        try {
          result = await withTimeout<
            InstallmentsStartResult | typeof TIMED_OUT
          >(onStartRef.current(program), START_TIMEOUT_MS, TIMED_OUT);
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
        window.location.assign(result.redirectUrl);
        return {};
      },
    });
  }, [t]);

  function choose(value: string) {
    selectedRef.current = value;
    setSelected(value);
  }

  function retry() {
    // A call that never answered holds the server's action queue, so a new call would wait behind it.
    if (loadError === "timeout") {
      window.location.reload();
      return;
    }
    setAttempt((count) => count + 1);
  }

  return (
    <div className="space-y-3 px-4 py-4">
      <p className="text-sm text-gray-600">{t("installmentsDescription")}</p>

      {programs === null && loadError === null && (
        <div className="min-h-48 animate-pulse rounded-xl bg-gray-200">
          <p role="status" className="p-4 text-sm text-gray-600">
            {t("installmentsLoading")}
          </p>
        </div>
      )}

      {loadError !== null && (
        <div className="space-y-3 rounded-xl border border-red-300 bg-red-50 px-4 py-3">
          <p role="alert" className="text-sm text-red-700">
            {t("installmentsLoadFailed")}
          </p>
          <button
            type="button"
            onClick={retry}
            className="min-h-11 rounded-lg border border-gray-300 bg-white px-4 text-sm font-medium text-gray-900 hover:bg-gray-50"
          >
            {t("installmentsRetry")}
          </button>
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
    </div>
  );
}
