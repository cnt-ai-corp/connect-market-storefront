"use client";

import { useTranslations } from "next-intl";

/**
 * Shown when installments was not arranged. The order is kept and the buyer
 * picks another method. It gives no reason.
 */
export function DeclinedNotice() {
  const t = useTranslations("actionErrors");

  return (
    <div className="rounded-sm border border-red-300 bg-red-50 px-4 py-3">
      <p className="text-sm text-red-700">{t("installmentsNotPlaced")}</p>
    </div>
  );
}
