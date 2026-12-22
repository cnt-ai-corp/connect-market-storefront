import { act, fireEvent, render, screen } from "@testing-library/react";
import { Suspense } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mockReplace = vi.fn();
let searchParams = "session=ps_xyz789";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string, values?: Record<string, string>) =>
    values ? `${key} ${Object.values(values).join(" ")}` : key,
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mockReplace, push: vi.fn() }),
  usePathname: () => "/us/en/confirm-payment/cart-1",
  useSearchParams: () => new URLSearchParams(searchParams),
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
const PENDING = { success: false, pending: true, status: "pending" } as const;
const originalLocation = window.location;
const reload = vi.fn();

async function renderPage() {
  const params = Promise.resolve({ id: "cart-1", country: "us", locale: "en" });
  await act(async () => {
    render(
      <Suspense fallback={null}>
        <ConfirmPaymentPage params={params} />
      </Suspense>,
    );
    await vi.advanceTimersByTimeAsync(10);
  });
}

async function passTime(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

function returnToTab() {
  act(() => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
}

describe("confirm-payment page when the outcome is unknown", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    searchParams = "session=ps_xyz789";
    mockReplace.mockReset();
    confirm.mockReset();
    reload.mockClear();
    vi.stubGlobal("location", { ...originalLocation, reload });
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => "visible",
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("a thrown call is retried and the order opens when the retry succeeds, never checkout", async () => {
    confirm
      .mockRejectedValueOnce(new TypeError("fetch failed"))
      .mockResolvedValueOnce({ success: true, order: null });

    await renderPage();
    await passTime(0);
    expect(screen.getByText("installmentsChecking")).toBeTruthy();
    expect(screen.queryByText("installmentsSigned")).toBeNull();

    await passTime(3_000);
    expect(mockReplace).toHaveBeenCalledWith("/us/en/order-placed/cart-1");
    expect(mockReplace).not.toHaveBeenCalledWith(
      expect.stringContaining("/checkout/"),
    );
  });

  it("a redirect result makes a thrown call an ordinary payment error, even with a session", async () => {
    searchParams = "session=ps_xyz789&redirectResult=abc";
    confirm.mockRejectedValue(new Error("boom"));

    await renderPage();
    await passTime(0);

    expect(mockReplace).toHaveBeenCalledWith(
      "/us/en/checkout/cart-1?payment_error=paymentError",
    );
  });

  it("a thrown call without a session in the address is an ordinary payment error", async () => {
    searchParams = "redirectResult=abc";
    confirm.mockRejectedValue(new Error("boom"));

    await renderPage();
    await passTime(0);

    expect(mockReplace).toHaveBeenCalledWith(
      "/us/en/checkout/cart-1?payment_error=paymentError",
    );
  });

  it("checks every 3 s for two minutes, every 15 s until ten minutes, then stops", async () => {
    confirm.mockResolvedValue(PENDING);

    await renderPage();
    await passTime(120_000);
    const twoMinutes = confirm.mock.calls.length;
    expect(twoMinutes).toBe(41);

    await passTime(15_000);
    expect(confirm.mock.calls.length).toBe(twoMinutes + 1);

    await passTime(600_000 - 135_000);
    const tenMinutes = confirm.mock.calls.length;

    await passTime(180_000);
    expect(confirm.mock.calls.length).toBe(tenMinutes);
  });

  it("after two minutes shows the continue text, a link, a refresh button and the last check time", async () => {
    confirm.mockResolvedValue(PENDING);

    await renderPage();
    await passTime(125_000);

    expect(screen.getByText("installmentsContinuing")).toBeTruthy();
    expect(screen.queryByText("installmentsUnknownOutcome")).toBeNull();
    expect(
      screen.getByText(/^installmentsLastChecked \d{2}:\d{2}$/),
    ).toBeTruthy();
    const refresh = screen.getByRole("button", { name: "installmentsRefresh" });
    expect(refresh.className).toContain("min-h-11");
    const link = screen.getByRole("link", { name: "installmentsOpenOrders" });
    expect(link.className).toContain("min-h-11");
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("the refresh button reloads the page", async () => {
    confirm.mockResolvedValue(PENDING);

    await renderPage();
    await passTime(125_000);
    fireEvent.click(
      screen.getByRole("button", { name: "installmentsRefresh" }),
    );

    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("returning to the tab after the checks stopped makes one check and no more", async () => {
    confirm.mockResolvedValue(PENDING);

    await renderPage();
    await passTime(600_000 + 1_000);
    const stopped = confirm.mock.calls.length;

    returnToTab();
    await passTime(0);
    expect(confirm.mock.calls.length).toBe(stopped + 1);

    await passTime(120_000);
    expect(confirm.mock.calls.length).toBe(stopped + 1);
  });

  it("a call with no answer after 30 s stops the checks, shows the block and reloads on return", async () => {
    confirm.mockReturnValue(new Promise(() => {}));

    await renderPage();
    await passTime(30_000);

    expect(screen.getByText("installmentsUnknownOutcome")).toBeTruthy();
    expect(screen.queryByText("installmentsContinuing")).toBeNull();
    expect(
      screen.getByRole("button", { name: "installmentsRefresh" }),
    ).toBeTruthy();

    await passTime(60_000);
    expect(confirm).toHaveBeenCalledTimes(1);

    returnToTab();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("a late success after the block still opens the order", async () => {
    let finish: (value: { success: true; order: null }) => void = () => {};
    confirm.mockReturnValue(
      new Promise<{ success: true; order: null }>((resolve) => {
        finish = resolve;
      }),
    );

    await renderPage();
    await passTime(30_000);
    await act(async () => {
      finish({ success: true, order: null });
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(mockReplace).toHaveBeenCalledWith("/us/en/order-placed/cart-1");
  });
});
