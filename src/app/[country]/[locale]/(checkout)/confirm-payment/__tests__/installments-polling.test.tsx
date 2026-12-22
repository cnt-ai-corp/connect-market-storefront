import { act, render, screen } from "@testing-library/react";
import { Suspense } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mockReplace = vi.fn();

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mockReplace, push: vi.fn() }),
  usePathname: () => "/us/en/confirm-payment/cart-1",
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

async function renderPage() {
  const params = Promise.resolve({ id: "cart-1", country: "us", locale: "en" });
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

describe("confirm-payment page for installments", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mockReplace.mockReset();
    confirm.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("checks again every 3 seconds while pending, then opens the order", async () => {
    confirm
      .mockResolvedValueOnce({
        success: false,
        pending: true,
        status: "pending",
      })
      .mockResolvedValueOnce({
        success: false,
        pending: true,
        status: "processing",
      })
      .mockResolvedValueOnce({ success: true, order: null });

    await renderPage();
    await passTime(0);
    expect(screen.getByText("installmentsWaitingSignature")).toBeTruthy();

    await passTime(3_000);
    expect(screen.getByText("installmentsSigned")).toBeTruthy();
    expect(mockReplace).not.toHaveBeenCalled();

    await passTime(3_000);
    expect(mockReplace).toHaveBeenCalledWith("/us/en/order-placed/cart-1");
    expect(confirm).toHaveBeenCalledTimes(3);
  });

  it("stops after two minutes and says the order will appear in the account", async () => {
    confirm.mockResolvedValue({
      success: false,
      pending: true,
      status: "pending",
    });

    await renderPage();
    await passTime(125_000);

    expect(screen.getByText("installmentsContinuing")).toBeTruthy();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("returns a declined installments to checkout with its message", async () => {
    confirm.mockResolvedValue({
      success: false,
      error: "installmentsNotPlaced",
    });

    await renderPage();
    await passTime(0);

    expect(mockReplace).toHaveBeenCalledWith(
      "/us/en/checkout/cart-1?payment_error=installmentsNotPlaced",
    );
  });
});
