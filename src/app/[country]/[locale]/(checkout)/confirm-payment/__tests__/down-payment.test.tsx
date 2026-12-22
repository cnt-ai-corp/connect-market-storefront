import { act, render, screen } from "@testing-library/react";
import { Suspense } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mockReplace = vi.fn();

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mockReplace, push: vi.fn() }),
  usePathname: () => "/us/ru/confirm-payment/cart-1",
  useSearchParams: () => new URLSearchParams("session=ps_xyz789"),
}));

const mockSetSummaryContent = vi.fn();
vi.mock("@/contexts/CheckoutContext", () => ({
  useCheckout: () => ({ setSummaryContent: mockSetSummaryContent }),
}));

vi.mock("@/lib/data/payment", () => ({
  confirmPaymentAndCompleteCart: vi.fn(),
}));

vi.mock("@/hooks/useFormatMoney", () => ({
  useFormatMoney:
    () =>
    (amount: string | null | undefined, currency: string | null | undefined) =>
      `${amount} ${currency}`,
}));

import { confirmPaymentAndCompleteCart } from "@/lib/data/payment";
import ConfirmPaymentPage from "../[id]/page";

const confirm = vi.mocked(confirmPaymentAndCompleteCart);

const NOW = new Date("2027-01-05T10:00:00Z");

const downPaymentAnswer = {
  success: false as const,
  pending: true as const,
  status: "processing",
  downPayment: {
    amount: 2500000,
    // One minute later than the page's clock, so the 10 ms render delay cannot round it down.
    expiresAt: "2027-01-05T12:31:00Z",
    claimedAt: null,
    state: "awaiting" as const,
    pageUrl: "https://pay.example.com/contract/1",
  },
};

async function renderPage(locale = "ru") {
  const params = Promise.resolve({ id: "cart-1", country: "us", locale });
  await act(async () => {
    render(
      <Suspense fallback={null}>
        <ConfirmPaymentPage params={params} />
      </Suspense>,
    );
    // Lets React resolve `use(params)` under fake timers before the checks run.
    await vi.advanceTimersByTimeAsync(10);
  });
}

async function passTime(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

describe("confirm-payment page: down payment notice", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    mockReplace.mockReset();
    confirm.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows the amount, deadline, time left and the payment link, with no QR code", async () => {
    confirm.mockResolvedValue(downPaymentAnswer);

    await renderPage();
    await passTime(0);

    expect(
      screen.getByRole("heading", { name: "Договор подписан" }),
    ).toBeTruthy();
    expect(screen.getByText(/25000\.00 RUB/)).toBeTruthy();
    expect(screen.getByText(/Осталось 2 ч 30 мин\./)).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Передать взнос" }).getAttribute("href"),
    ).toBe("https://pay.example.com/contract/1");
    expect(document.querySelector("canvas, img")).toBeNull();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("shows the waiting text once the customer has marked the payment", async () => {
    confirm.mockResolvedValue({
      ...downPaymentAnswer,
      downPayment: {
        ...downPaymentAnswer.downPayment,
        claimedAt: "2027-01-05T09:00:00Z",
      },
    });

    await renderPage();
    await passTime(0);

    expect(
      screen.getByText(
        "Вы отметили, что взнос передан. Ждём подтверждения продавца.",
      ),
    ).toBeTruthy();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("keeps the page open after the deadline passes, with the seller waiting text", async () => {
    confirm.mockResolvedValue({
      ...downPaymentAnswer,
      downPayment: {
        ...downPaymentAnswer.downPayment,
        expiresAt: "2027-01-05T09:00:00Z",
      },
    });

    await renderPage();
    await passTime(0);

    expect(screen.getByText("Ждём ответа продавца.")).toBeTruthy();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("keeps the notice and shows the offline text after an unknown answer", async () => {
    confirm.mockResolvedValueOnce(downPaymentAnswer).mockResolvedValueOnce({
      success: false,
      pending: true,
      status: "unknown",
    });

    await renderPage();
    await passTime(0);
    await passTime(60_000);

    expect(
      screen.getByRole("heading", { name: "Договор подписан" }),
    ).toBeTruthy();
    expect(
      screen.getByText("Нет связи. Показываем последнее известное состояние."),
    ).toBeTruthy();
  });

  it("opens the order when the payment completes", async () => {
    confirm
      .mockResolvedValueOnce(downPaymentAnswer)
      .mockResolvedValueOnce({ success: true, order: null });

    await renderPage();
    await passTime(0);
    expect(mockReplace).not.toHaveBeenCalled();

    await passTime(60_000);
    expect(mockReplace).toHaveBeenCalledWith("/us/ru/order-placed/cart-1");
  });

  it("returns to checkout with the error when the down payment is cancelled", async () => {
    confirm.mockResolvedValueOnce(downPaymentAnswer).mockResolvedValueOnce({
      success: false,
      error: "installmentsNotPlaced",
    });

    await renderPage();
    await passTime(0);
    await passTime(60_000);

    expect(mockReplace).toHaveBeenCalledWith(
      "/us/ru/checkout/cart-1?payment_error=installmentsNotPlaced",
    );
  });

  it("keeps the notice after two minutes and checks again every 60 seconds", async () => {
    confirm.mockResolvedValue(downPaymentAnswer);

    await renderPage();
    await passTime(125_000);

    expect(
      screen.getByRole("heading", { name: "Договор подписан" }),
    ).toBeTruthy();
    expect(confirm).toHaveBeenCalledTimes(3);

    await passTime(60_000);
    expect(confirm).toHaveBeenCalledTimes(4);
  });

  it("shows no down payment notice in English and keeps the old text", async () => {
    confirm.mockResolvedValue(downPaymentAnswer);

    await renderPage("en");
    await passTime(0);

    expect(
      screen.queryByRole("heading", { name: "Договор подписан" }),
    ).toBeNull();
    expect(screen.getByText("installmentsSigned")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Передать взнос" })).toBeNull();
  });
});
