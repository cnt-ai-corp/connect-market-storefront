import { act, fireEvent, render, screen } from "@testing-library/react";
import { Suspense } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mockReplace = vi.fn();

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string, values?: Record<string, string>) =>
    values ? `${key} ${Object.values(values).join(" ")}` : key,
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mockReplace, push: vi.fn() }),
  usePathname: () => "/ru/ru/confirm-payment/cart-1",
  useSearchParams: () => new URLSearchParams("session=ps_xyz789"),
}));

const mockSetSummaryContent = vi.fn();
vi.mock("@/contexts/CheckoutContext", () => ({
  useCheckout: () => ({ setSummaryContent: mockSetSummaryContent }),
}));

vi.mock("@/lib/data/payment", () => ({
  confirmPaymentAndCompleteCart: vi.fn(),
}));

import { confirmPaymentAndCompleteCart } from "@/lib/data/payment";
import ConfirmPaymentPage from "../[id]/page";

const confirm = vi.mocked(confirmPaymentAndCompleteCart);

const QR_URL = "https://qr.example.com/q/abc";
const PAGE_URL = "https://pay.example.com/sign/1";
const PENDING = { success: false, pending: true, status: "pending" } as const;
const UNKNOWN_RESULT = {
  success: false,
  pending: true,
  status: "unknown",
} as const;
const reload = vi.fn();

function withCode(status = "pending", awaitingCustomer = true) {
  return {
    success: false,
    pending: true,
    status,
    installment: { qrUrl: QR_URL, pageUrl: PAGE_URL, awaitingCustomer },
  } as const;
}

async function renderPage(locale = "ru") {
  const params = Promise.resolve({ id: "cart-1", country: "ru", locale });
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

function qrCode() {
  return screen.queryByRole("img", { name: /QR-код/ });
}

function refreshButton() {
  return screen.getByRole("button", { name: "Обновить" });
}

describe("confirm-payment page with the QR code", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mockReplace.mockReset();
    confirm.mockReset();
    // A check that never answers, unless a test sets its own answer.
    confirm.mockReturnValue(new Promise(() => {}));
    reload.mockClear();
    vi.stubGlobal("location", { reload });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("shows the QR code and the page link, and no QR address in any link", async () => {
    confirm.mockResolvedValue(withCode());

    await renderPage();
    await passTime(0);

    expect(qrCode()).not.toBeNull();
    expect(
      screen
        .getByRole("link", { name: "Открыть страницу оплаты" })
        .getAttribute("href"),
    ).toBe(PAGE_URL);
    for (const element of Array.from(document.querySelectorAll("[href]"))) {
      expect(element.getAttribute("href")).not.toBe(QR_URL);
    }
  });

  it("clears the order summary, since this page has none", async () => {
    mockSetSummaryContent.mockClear();
    confirm.mockReturnValue(new Promise(() => {}));

    await renderPage();

    expect(mockSetSummaryContent).toHaveBeenCalledWith(null);
  });

  it("keeps the QR code on screen after three minutes", async () => {
    confirm.mockResolvedValue(withCode());

    await renderPage();
    await passTime(180_000);

    expect(qrCode()).not.toBeNull();
    expect(screen.queryByText("installmentsContinuing")).toBeNull();
  });

  it("keeps the QR code and offers a refresh when a check gives no answer", async () => {
    confirm
      .mockResolvedValueOnce(withCode())
      .mockResolvedValueOnce(UNKNOWN_RESULT)
      .mockResolvedValue(withCode());

    await renderPage();
    await passTime(3_000);

    expect(qrCode()).not.toBeNull();
    expect(screen.getByText(/Нет связи/)).toBeTruthy();

    const callsBefore = confirm.mock.calls.length;
    fireEvent.click(refreshButton());
    expect(confirm.mock.calls.length).toBe(callsBefore + 1);
  });

  it("keeps the QR code and reloads the page when a check has stalled", async () => {
    confirm
      .mockResolvedValueOnce(withCode())
      .mockReturnValueOnce(new Promise(() => {}));

    await renderPage();
    await passTime(3_000);
    await passTime(30_000);

    expect(qrCode()).not.toBeNull();
    expect(screen.getByText(/Нет связи/)).toBeTruthy();

    fireEvent.click(refreshButton());
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("shows the last check time and a refresh button after ten minutes", async () => {
    confirm.mockResolvedValue(withCode());

    await renderPage();
    await passTime(601_000);

    expect(qrCode()).not.toBeNull();
    expect(screen.getByText(/installmentsLastChecked/)).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "installmentsRefresh" }),
    ).toBeTruthy();
  });

  it("opens the order when the server confirms it after the code was shown", async () => {
    confirm
      .mockResolvedValueOnce(withCode())
      .mockResolvedValueOnce({ success: true, order: null });

    await renderPage();
    await passTime(0);
    expect(qrCode()).not.toBeNull();

    await passTime(3_000);
    expect(mockReplace).toHaveBeenCalledWith("/ru/ru/order-placed/cart-1");
  });

  it("shows the code while the buyer must still confirm a processing contract", async () => {
    confirm.mockResolvedValue(withCode("processing", true));

    await renderPage();
    await passTime(0);

    expect(qrCode()).not.toBeNull();
  });

  it("shows no code for a processing contract the buyer no longer has to sign", async () => {
    confirm.mockResolvedValue(withCode("processing", false));

    await renderPage();
    await passTime(0);

    expect(qrCode()).toBeNull();
    expect(screen.getByText("installmentsSigned")).toBeTruthy();
  });

  it("takes the code away when a pending answer has no code", async () => {
    confirm.mockResolvedValueOnce(withCode()).mockResolvedValueOnce(PENDING);

    await renderPage();
    await passTime(0);
    expect(qrCode()).not.toBeNull();

    await passTime(3_000);
    expect(qrCode()).toBeNull();
    expect(screen.getByText("installmentsWaitingSignature")).toBeTruthy();
  });

  it("shows the old view without a code in English", async () => {
    confirm.mockResolvedValue(withCode());

    await renderPage("en");
    await passTime(0);

    expect(qrCode()).toBeNull();
    expect(screen.getByText("installmentsWaitingSignature")).toBeTruthy();
  });

  it("shows the old view when the answer has no code", async () => {
    confirm.mockResolvedValue(PENDING);

    await renderPage();
    await passTime(0);

    expect(qrCode()).toBeNull();
    expect(screen.getByText("installmentsWaitingSignature")).toBeTruthy();
  });
});
