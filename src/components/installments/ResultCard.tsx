"use client";

import { useTranslations } from "next-intl";
import { useFormatMoney } from "@/hooks/useFormatMoney";

interface ResultCardProps {
  amount: string;
  currency: string;
  /** "placed": the order is made in installments. The others are still in progress. */
  status: "placed" | "waiting" | "processing";
}

/** The installments result on the order page. Renders what it is given, nothing more. */
export function ResultCard({ amount, currency, status }: ResultCardProps) {
  const t = useTranslations("orders");
  const tc = useTranslations("checkout");
  const formatMoney = useFormatMoney();

  let label = t("installmentsPlaced");
  if (status === "waiting") label = tc("installmentsWaitingSignature");
  if (status === "processing") label = tc("installmentsSigned");

  return (
    <div className="px-4 py-3">
      <p className="text-sm font-medium text-gray-900">{label}</p>
      <p className="text-xs text-gray-500">{formatMoney(amount, currency)}</p>
    </div>
  );
}
