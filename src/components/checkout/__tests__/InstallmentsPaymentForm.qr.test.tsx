import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { InstallmentProgram } from "@/lib/connect-market/installment-programs";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
  useLocale: () => "ru",
}));

vi.mock("@/lib/data/installments", () => ({
  listInstallmentPrograms: vi.fn(),
}));

import {
  InstallmentsPaymentForm,
  type InstallmentsPaymentFormHandle,
  type InstallmentsStartResult,
} from "@/components/checkout/InstallmentsPaymentForm";

const REDIRECT_URL = "https://pay.example.com/sign/1";
const WAIT_URL = "/ru/ru/confirm-payment/cart_abc123?session=ps_xyz789";

const PROGRAM: InstallmentProgram = {
  program: "bnpl",
  title: "Первая программа",
  subtitle: "Подзаголовок",
  example: {
    planTitle: "План",
    downPayment: 0,
    markup: 0,
    totalAmount: 1000,
    schedule: [{ n: 1, dueDate: "2027-01-05", amount: 1000 }],
  },
};

const fetchMock = vi.fn();
const assign = vi.fn();
let desktop = true;

/** Renders the form, lets the programs load, then presses Place order with the given start answer. */
async function placeOrder(start: InstallmentsStartResult) {
  let handle: InstallmentsPaymentFormHandle | undefined;
  const onStart = vi.fn().mockResolvedValue(start);
  render(
    <InstallmentsPaymentForm
      cartId="cart_abc123"
      amount="1000.00"
      currency="RUB"
      onReady={(h) => {
        handle = h;
      }}
      onStart={onStart}
    />,
  );
  await screen.findByText("Первая программа");
  if (!handle) throw new Error("form did not register its handle");
  const confirm = handle;
  await act(async () => {
    await confirm.confirmPayment("ignored");
  });
  return onStart;
}

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockResolvedValue(Response.json({ programs: [PROGRAM] }));
  assign.mockReset();
  desktop = true;
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("location", { assign });
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({ matches: desktop })),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("InstallmentsPaymentForm: QR wait page on a computer", () => {
  it("opens the wait page on a computer when the server gives one", async () => {
    await placeOrder({
      success: true,
      redirectUrl: REDIRECT_URL,
      waitUrl: WAIT_URL,
    });

    expect(assign).toHaveBeenCalledWith(WAIT_URL);
  });

  it("opens the provider on a phone, even when a wait page is given", async () => {
    desktop = false;
    await placeOrder({
      success: true,
      redirectUrl: REDIRECT_URL,
      waitUrl: WAIT_URL,
    });

    expect(assign).toHaveBeenCalledWith(REDIRECT_URL);
  });

  it("opens the provider on a computer when no wait page is given", async () => {
    await placeOrder({ success: true, redirectUrl: REDIRECT_URL });

    expect(assign).toHaveBeenCalledWith(REDIRECT_URL);
  });
});
