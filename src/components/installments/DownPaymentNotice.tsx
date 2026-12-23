"use client";

import { useEffect, useState } from "react";
import { useFormatMoney } from "@/hooks/useFormatMoney";
import { kopecksToDecimal } from "./format";

export interface DownPayment {
  /** Whole kopecks. */
  amount: number;
  expiresAt: string | null;
  claimedAt: string | null;
  state: "awaiting" | "not_received";
  pageUrl?: string;
}

interface DownPaymentNoticeProps {
  downPayment: DownPayment;
  onRefresh: () => void;
  lastCheckedAt: Date | null;
  offline: boolean;
}

const DEADLINE_FORMAT = new Intl.DateTimeFormat("ru", {
  day: "numeric",
  month: "long",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** Hours and minutes left, such as "2 ч 30 мин". */
function timeLeft(ms: number): string {
  const minutes = Math.floor(ms / 60_000);
  return `${Math.floor(minutes / 60)} ч ${minutes % 60} мин`;
}

/**
 * Tells the buyer to hand the first payment to the seller. The deadline is
 * shown only while it is in the future. The seller's answer decides the order,
 * so a passed deadline still shows a waiting message.
 */
export function DownPaymentNotice({
  downPayment,
  onRefresh,
  lastCheckedAt,
  offline,
}: DownPaymentNoticeProps) {
  const formatAmount = useFormatMoney();
  // The clock moves on its own, so "time left" does not freeze when the checks stop.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = () => {
      if (document.visibilityState === "visible") setNow(Date.now());
    };
    const timer = setInterval(tick, 60_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);
  const deadline = downPayment.expiresAt
    ? new Date(downPayment.expiresAt)
    : null;
  const hasDeadline = deadline !== null && !Number.isNaN(deadline.getTime());
  const msLeft = hasDeadline ? deadline.getTime() - now : 0;

  const amount = formatAmount(kopecksToDecimal(downPayment.amount), "RUB");
  // The payment screen is shown only while the buyer still has to pay. Once
  // the buyer has marked the payment, or the deadline has passed, the text must
  // not invite a second payment.
  const mode =
    downPayment.state === "not_received"
      ? "notReceived"
      : downPayment.claimedAt !== null
        ? "claimed"
        : hasDeadline && msLeft <= 0
          ? "expired"
          : "awaiting";
  const notReceived = mode === "notReceived";

  let statusText: string | null = null;
  if (mode === "claimed") {
    statusText = "Вы отметили, что взнос передан. Ждём подтверждения продавца.";
  } else if (mode === "expired") {
    statusText = "Ждём ответа продавца.";
  } else if (mode === "awaiting" && hasDeadline) {
    statusText = `Передать нужно до ${DEADLINE_FORMAT.format(deadline)}. Осталось ${timeLeft(msLeft)}.`;
  }

  return (
    <section className="flex flex-col gap-4 text-center">
      {notReceived ? (
        <>
          <h1 className="text-xl font-semibold text-gray-900">
            Продавец не получил взнос
          </h1>
          <p className="text-sm text-gray-700">
            Свяжитесь с продавцом. Взнос {amount} можно передать ещё раз или
            отказаться от покупки на странице договора.
          </p>
        </>
      ) : (
        <>
          <h1 className="text-xl font-semibold text-gray-900">
            Договор подписан
          </h1>
          {mode === "claimed" && (
            <p className="text-sm text-gray-700">
              Первый взнос {amount}. Заказ оформится, когда продавец подтвердит
              получение.
            </p>
          )}
          {mode === "expired" && (
            <p className="text-sm text-gray-700">
              Срок передачи взноса {amount} вышел. Не передавайте деньги, пока
              продавец не ответит.
            </p>
          )}
          {mode === "awaiting" && (
            <p className="text-sm text-gray-700">
              Передайте продавцу первый взнос {amount} и отметьте это на
              странице договора. Заказ оформится, когда продавец подтвердит
              получение.
            </p>
          )}
        </>
      )}
      {statusText && <p className="text-sm text-gray-700">{statusText}</p>}
      <p className="text-sm text-gray-500">
        Страницу можно закрыть: оформление не потеряется.
      </p>
      {offline && (
        <p className="text-sm text-amber-700">
          Нет связи. Показываем последнее известное состояние.
        </p>
      )}
      {lastCheckedAt && (
        <p className="text-xs text-gray-500">
          Последняя проверка:{" "}
          {lastCheckedAt.toLocaleTimeString("ru", {
            hour: "2-digit",
            minute: "2-digit",
            hourCycle: "h23",
          })}
        </p>
      )}
      <div className="flex flex-col items-stretch gap-3">
        {downPayment.pageUrl && (
          <a
            href={downPayment.pageUrl}
            className="inline-flex min-h-11 items-center justify-center rounded-lg bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-700"
          >
            {mode === "awaiting" ? "Передать взнос" : "Открыть договор"}
          </a>
        )}
        <button
          type="button"
          onClick={onRefresh}
          className="min-h-11 rounded-lg border border-gray-300 bg-white px-4 text-sm font-medium text-gray-900 hover:bg-gray-50"
        >
          Обновить статус
        </button>
      </div>
    </section>
  );
}
