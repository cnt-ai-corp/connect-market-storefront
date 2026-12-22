"use client";

import { useLocale } from "next-intl";
import { useFormatMoney } from "@/hooks/useFormatMoney";
import { useInstallmentCalculator } from "@/hooks/useInstallmentCalculator";
import type {
  CalculatorItem,
  InstallmentCalculatorOption,
} from "@/lib/connect-market/installment-calculator";
import { kopecksToDecimal } from "./format";

interface InstallmentCalculatorProps {
  items: CalculatorItem[];
  currency: string;
}

const INTERVAL_TEXT: Record<
  NonNullable<InstallmentCalculatorOption["interval"]>,
  string
> = {
  week: " каждую неделю",
  two_weeks: " каждые 2 недели",
  month: " каждый месяц",
};

/** The Russian noun for a count of payments: 1 платёж, 3 платежа, 5 платежей. */
function paymentWord(count: number): string {
  const last = count % 10;
  const lastTwo = count % 100;
  if (last === 1 && lastTwo !== 11) return "платёж";
  if (last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14)) {
    return "платежа";
  }
  return "платежей";
}

/** The installment amounts under the price. Shown only on the Russian page in rubles. */
export function InstallmentCalculator({
  items,
  currency,
}: InstallmentCalculatorProps) {
  const locale = useLocale();
  const formatMoney = useFormatMoney();
  const enabled = locale === "ru" && currency === "RUB";
  const calculation = useInstallmentCalculator(items, enabled);
  if (!enabled || !calculation) return null;

  const money = (kopecks: number) =>
    formatMoney(kopecksToDecimal(kopecks), currency);

  return (
    <div className="mt-4 space-y-2 text-sm text-gray-700">
      {calculation.options.map((option) => {
        const payments = `${option.installments} ${paymentWord(option.installments)} по ${money(option.regularPayment)}${option.interval ? INTERVAL_TEXT[option.interval] : ""}`;
        return (
          <div key={option.program}>
            <p>
              {option.downPayment > 0
                ? `В рассрочку: первый взнос ${money(option.downPayment)}, затем ${payments}`
                : `В рассрочку: ${payments}`}
            </p>
            {option.markup > 0 && (
              <p>{`Полная сумма: ${money(option.totalAmount)}`}</p>
            )}
          </div>
        );
      })}
      <p className="text-gray-500">Точные условия увидите до подписания</p>
    </div>
  );
}
