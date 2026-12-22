"use client";

import { useTranslations } from "next-intl";
import { useFormatMoney } from "@/hooks/useFormatMoney";
import { kopecksToDecimal } from "./format";

interface PriceRowsProps {
  /** Includes the markup. */
  totalAmount: number;
  markup: number;
  currency: string;
}

/** Price, markup and total. The price is the total without the markup. */
export function PriceRows({ totalAmount, markup, currency }: PriceRowsProps) {
  const t = useTranslations("checkout");
  const formatMoney = useFormatMoney();
  return (
    <div className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 border-t border-gray-200 pt-3 text-sm">
      <span className="text-gray-500">{t("installmentPrice")}</span>
      <span className="text-right">
        {formatMoney(kopecksToDecimal(totalAmount - markup), currency)}
      </span>
      <span className="text-gray-500">{t("installmentMarkup")}</span>
      <span className="text-right">
        {markup === 0
          ? t("installmentNoMarkup")
          : formatMoney(kopecksToDecimal(markup), currency)}
      </span>
      <span className="font-medium">{t("installmentTotal")}</span>
      <span className="text-right font-medium">
        {formatMoney(kopecksToDecimal(totalAmount), currency)}
      </span>
    </div>
  );
}
