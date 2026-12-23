import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/hooks/useFormatMoney", () => ({
  useFormatMoney:
    () =>
    (amount: string | null | undefined, currency: string | null | undefined) =>
      `${amount} ${currency}`,
}));

import { DownPaymentNotice } from "../DownPaymentNotice";

const PAGE_URL = "https://pay.example.com/contract/1";
const NOW = new Date("2027-01-05T10:00:00Z");

function props(
  overrides: Partial<
    Parameters<typeof DownPaymentNotice>[0]["downPayment"]
  > = {},
) {
  return {
    downPayment: {
      amount: 2500000,
      expiresAt: "2027-01-05T12:30:00Z",
      claimedAt: null,
      state: "awaiting" as const,
      pageUrl: PAGE_URL,
      ...overrides,
    },
    onRefresh: vi.fn(),
    lastCheckedAt: null,
    offline: false,
  };
}

describe("DownPaymentNotice", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows the amount, the deadline and the time left, with a link and no QR code", () => {
    const { container } = render(<DownPaymentNotice {...props()} />);

    expect(
      screen.getByRole("heading", { name: "Договор подписан" }),
    ).toBeTruthy();
    expect(screen.getByText(/25000\.00 RUB/)).toBeTruthy();
    expect(screen.getByText(/Осталось 2 ч 30 мин\./)).toBeTruthy();
    expect(screen.getByText(/Передать нужно до/)).toBeTruthy();
    const link = screen.getByRole("link", { name: "Передать взнос" });
    expect(link.getAttribute("href")).toBe(PAGE_URL);
    expect(container.querySelector("img, canvas, svg")).toBeNull();
    expect(
      screen.getByText("Страницу можно закрыть: оформление не потеряется."),
    ).toBeTruthy();
  });

  it("says the seller is waiting once the customer has marked the payment", () => {
    render(
      <DownPaymentNotice {...props({ claimedAt: "2027-01-05T09:00:00Z" })} />,
    );

    expect(
      screen.getByText(
        "Вы отметили, что взнос передан. Ждём подтверждения продавца.",
      ),
    ).toBeTruthy();
    expect(screen.getByText(/Первый взнос 25000\.00 RUB\./)).toBeTruthy();
    expect(screen.queryByText(/Передайте продавцу/)).toBeNull();
    expect(screen.queryByRole("link", { name: "Передать взнос" })).toBeNull();
    expect(screen.getByRole("link", { name: "Открыть договор" })).toBeTruthy();
    expect(screen.queryByText(/Осталось/)).toBeNull();
  });

  it("says the seller is waiting once the deadline has passed, and keeps the link", () => {
    render(
      <DownPaymentNotice {...props({ expiresAt: "2027-01-05T09:00:00Z" })} />,
    );

    expect(
      screen.getByText(
        /Срок передачи взноса 25000\.00 RUB вышел\. Не передавайте деньги, пока продавец не ответит\./,
      ),
    ).toBeTruthy();
    expect(screen.getByText("Ждём ответа продавца.")).toBeTruthy();
    expect(screen.queryByText(/Передайте продавцу/)).toBeNull();
    expect(screen.queryByText(/Передать нужно до/)).toBeNull();
    expect(screen.queryByRole("link", { name: "Передать взнос" })).toBeNull();
    expect(screen.getByRole("link", { name: "Открыть договор" })).toBeTruthy();
  });

  it("shows no deadline line when the deadline is missing or not a date", () => {
    const { rerender } = render(
      <DownPaymentNotice {...props({ expiresAt: null })} />,
    );
    expect(screen.queryByText(/Передать нужно до/)).toBeNull();
    expect(screen.queryByText("Ждём ответа продавца.")).toBeNull();

    rerender(<DownPaymentNotice {...props({ expiresAt: "не дата" })} />);
    expect(screen.queryByText(/Передать нужно до/)).toBeNull();
    expect(screen.queryByText("Ждём ответа продавца.")).toBeNull();
  });

  it("shows no link when the page address is missing", () => {
    render(<DownPaymentNotice {...props({ pageUrl: undefined })} />);

    expect(screen.queryByRole("link", { name: "Передать взнос" })).toBeNull();
  });

  it("shows the offline notice when the answer is unknown", () => {
    render(<DownPaymentNotice {...{ ...props(), offline: true }} />);

    expect(
      screen.getByText("Нет связи. Показываем последнее известное состояние."),
    ).toBeTruthy();
  });

  it("calls onRefresh from the refresh button, which is at least 44 pixels high", () => {
    const view = props();
    render(<DownPaymentNotice {...view} />);

    const button = screen.getByRole("button", { name: "Обновить статус" });
    expect(button.className).toContain("min-h-11");
    fireEvent.click(button);
    expect(view.onRefresh).toHaveBeenCalledTimes(1);
  });

  it("shows the not received text and the reopen link, with no deadline or claim line", () => {
    render(
      <DownPaymentNotice
        {...props({ state: "not_received", claimedAt: "2027-01-05T09:00:00Z" })}
      />,
    );

    expect(
      screen.getByRole("heading", { name: "Продавец не получил взнос" }),
    ).toBeTruthy();
    expect(
      screen.getByText(
        /Свяжитесь с продавцом\. Взнос 25000\.00 RUB можно передать ещё раз или отказаться от покупки на странице договора\./,
      ),
    ).toBeTruthy();
    expect(screen.queryByText(/Осталось/)).toBeNull();
    expect(
      screen.queryByText(
        "Вы отметили, что взнос передан. Ждём подтверждения продавца.",
      ),
    ).toBeNull();
    const link = screen.getByRole("link", { name: "Открыть договор" });
    expect(link.getAttribute("href")).toBe(PAGE_URL);
    expect(screen.queryByRole("link", { name: "Передать взнос" })).toBeNull();
  });

  it("counts the time left down by itself, then shows the waiting text after the deadline", () => {
    render(<DownPaymentNotice {...props()} />);
    expect(screen.getByText(/Осталось 2 ч 30 мин\./)).toBeTruthy();

    act(() => {
      vi.advanceTimersByTime(2 * 60_000);
    });
    expect(screen.getByText(/Осталось 2 ч 28 мин\./)).toBeTruthy();

    act(() => {
      vi.advanceTimersByTime(3 * 60 * 60_000);
    });
    expect(screen.getByText("Ждём ответа продавца.")).toBeTruthy();
    expect(screen.queryByText(/Передать нужно до/)).toBeNull();
  });
});
