"use client";

import { useLocale, useTranslations } from "next-intl";
import { useFormatMoney } from "@/hooks/useFormatMoney";
import type { InstallmentOrderSummary } from "@/lib/connect-market/installment-programs";
import { formatDueDate, kopecksToDecimal } from "./format";
import { PriceRows } from "./PriceRows";

interface InstallmentSummaryProps {
  summary: InstallmentOrderSummary;
  currency: string;
}

/** The installment plan of a placed order. Shows what the summary holds, nothing more. */
export function InstallmentSummary({
  summary,
  currency,
}: InstallmentSummaryProps) {
  const t = useTranslations("checkout");
  const locale = useLocale();
  const formatMoney = useFormatMoney();

  return (
    <div className="space-y-4 rounded-xl border border-gray-200 bg-white p-4">
      <div className="flex flex-col">
        <span className="font-medium text-gray-900">
          {t("installmentSummaryTitle")}
        </span>
        <span className="text-sm text-gray-500">
          {summary.partnerTitle} · {summary.planTitle}
        </span>
      </div>

      <div className="grid grid-cols-[repeat(auto-fit,minmax(6.5rem,1fr))] gap-x-3 gap-y-3 text-sm">
        {summary.schedule.map((payment) => (
          <span key={payment.n} className="flex flex-col">
            <span className="whitespace-nowrap font-medium text-gray-900">
              {formatMoney(kopecksToDecimal(payment.amount), currency)}
            </span>
            <span className="text-gray-500">
              {formatDueDate(payment.dueDate, locale)}
            </span>
          </span>
        ))}
      </div>

      <PriceRows
        totalAmount={summary.totalAmount}
        markup={summary.markup}
        currency={currency}
      />

      <p className="text-xs text-gray-500">
        {t("installmentLastDue", {
          date: formatDueDate(summary.lastDueDate, locale),
        })}
      </p>
    </div>
  );
}
