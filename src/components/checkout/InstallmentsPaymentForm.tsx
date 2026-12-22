"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";
import { isHttpsUrl } from "@/lib/connect-market/installments";

export type InstallmentsStartResult =
  | { success: true; redirectUrl: string }
  | { success: false; error: string };

export interface InstallmentsPaymentFormHandle {
  /**
   * Starts the installments payment and opens the provider's page. The
   * argument is ignored: the marketplace server sets the return address.
   */
  confirmPayment: (_returnUrl: string) => Promise<{ error?: string }>;
}

interface InstallmentsPaymentFormProps {
  onReady: (handle: InstallmentsPaymentFormHandle) => void;
  /** Creates the payment session and remembers the visit. Runs on Place order. */
  onStart: () => Promise<InstallmentsStartResult>;
}

export function InstallmentsPaymentForm({
  onReady,
  onStart,
}: InstallmentsPaymentFormProps) {
  const t = useTranslations("checkout");
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;
  const onStartRef = useRef(onStart);
  onStartRef.current = onStart;

  useEffect(() => {
    onReadyRef.current({
      confirmPayment: async () => {
        const result = await onStartRef.current();
        if (!result.success) return { error: result.error };
        if (!isHttpsUrl(result.redirectUrl)) {
          return { error: t("installmentsRedirectFailed") };
        }
        window.location.assign(result.redirectUrl);
        return {};
      },
    });
  }, [t]);

  return (
    <div className="px-4 py-4">
      <p className="text-sm text-gray-600">{t("installmentsDescription")}</p>
    </div>
  );
}
