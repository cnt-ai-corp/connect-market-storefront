"use client";

import { useTranslations } from "next-intl";
import { useFormatMoney } from "@/hooks/useFormatMoney";

interface MethodCardProps {
  amount: string;
  currency: string;
  selected: boolean;
  /** "waiting" while the buyer's contract is still being signed. */
  status: "idle" | "waiting";
}

/** The installments choice in the payment list. Renders what it is given, nothing more. */
export function MethodCard({
  amount,
  currency,
  selected,
  status,
}: MethodCardProps) {
  const t = useTranslations("checkout");
  const formatMoney = useFormatMoney();

  return (
    <div
      className={`px-4 py-3 ${selected ? "bg-white" : "bg-gray-50"}`}
      data-selected={selected}
    >
      <p className="text-sm font-medium text-gray-900">
        {formatMoney(amount, currency)}
      </p>
      <p className="text-xs text-gray-500">
        {status === "waiting"
          ? t("installmentsWaitingSignature")
          : t("installmentsDescription")}
      </p>
    </div>
  );
}
