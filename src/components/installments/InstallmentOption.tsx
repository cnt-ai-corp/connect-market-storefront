"use client";

import { InstallmentOption as InstallmentOptionCard } from "@cnt-ai/connect-installments";
import { useLocale, useTranslations } from "next-intl";
import { useFormatMoney } from "@/hooks/useFormatMoney";
import type { InstallmentPayment } from "@/lib/connect-market/installment-programs";
import { formatDueDate, kopecksToDecimal } from "./format";
import { PriceRows } from "./PriceRows";

export interface InstallmentOptionProps {
  program: string;
  title: string;
  subtitle: string;
  example: {
    planTitle: string;
    downPayment: number;
    markup: number;
    totalAmount: number;
    schedule: InstallmentPayment[];
  };
  name: string;
  value: string;
  checked: boolean;
  disabled?: boolean;
  onSelect?: (value: string) => void;
  currency: string;
}

/** One radio card per program: the payments, then the price rows. */
export function InstallmentOption({
  program,
  title,
  subtitle,
  example,
  name,
  value,
  checked,
  disabled,
  onSelect,
  currency,
}: InstallmentOptionProps) {
  const t = useTranslations("checkout");
  const locale = useLocale();
  const formatMoney = useFormatMoney();

  // The shared block is Russian-only and rubles-only; other pages keep the old markup.
  if (
    locale === "ru" &&
    currency === "RUB" &&
    (program === "bnpl" || program === "murabaha")
  ) {
    return (
      <>
        <InstallmentOptionCard
          program={program}
          title={title}
          subtitle={subtitle}
          example={example}
          name={name}
          value={value}
          checked={checked}
          disabled={disabled}
          onSelect={onSelect}
        />
        <p className="mt-2 text-xs text-gray-500">
          {t("installmentExampleNote")}
        </p>
      </>
    );
  }

  const count = example.schedule.length;

  return (
    <label
      className={`flex flex-col gap-4 rounded-xl border p-5 transition-colors ${
        checked ? "border-gray-900" : "border-gray-200"
      } ${disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer"} bg-white`}
    >
      <span className="flex items-start gap-3">
        <input
          type="radio"
          name={name}
          value={value}
          checked={checked}
          disabled={disabled}
          onChange={() => onSelect?.(value)}
          className="mt-1 size-5 shrink-0 accent-gray-900"
        />
        <span className="flex flex-col">
          <span className="font-medium text-gray-900">{title}</span>
          <span className="text-sm text-gray-500">{subtitle}</span>
        </span>
      </span>

      <span className="flex gap-1" aria-hidden="true">
        {example.schedule.map((payment, index) => (
          <span
            key={payment.n}
            className={`h-1.5 flex-1 rounded-full ${index === 0 ? "bg-gray-900" : "bg-gray-200"}`}
            style={{ flexBasis: `${100 / count}%` }}
          />
        ))}
      </span>

      <span className="grid grid-cols-2 gap-x-3 gap-y-3 text-sm sm:grid-cols-4">
        {example.schedule.map((payment) => (
          <span key={payment.n} className="flex flex-col">
            <span className="font-medium text-gray-900">
              {formatMoney(kopecksToDecimal(payment.amount), currency)}
            </span>
            <span className="text-gray-500">
              {formatDueDate(payment.dueDate, locale)}
            </span>
          </span>
        ))}
      </span>

      <PriceRows
        totalAmount={example.totalAmount}
        markup={example.markup}
        currency={currency}
      />

      <span className="text-xs text-gray-500">
        {t("installmentExampleNote")}
      </span>
    </label>
  );
}
