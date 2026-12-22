import type { Cart, PaymentMethod } from "@spree/sdk";
import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

vi.mock("@/components/checkout/StripePaymentForm", () => ({
  StripePaymentForm: () => null,
  confirmWithSavedCard: vi.fn(),
}));
vi.mock("@/components/checkout/AdyenPaymentForm", () => ({
  AdyenPaymentForm: () => null,
}));
vi.mock("@/components/checkout/PayPalPaymentForm", () => ({
  PayPalPaymentForm: () => null,
}));
vi.mock("@/components/checkout/AddressFormFields", () => ({
  AddressFormFields: () => null,
}));
vi.mock("@/lib/data/credit-cards", () => ({
  getCreditCards: vi.fn().mockResolvedValue({ data: [] }),
}));

const createCheckoutPaymentSession = vi.fn();
vi.mock("@/lib/data/payment", () => ({
  createCheckoutPaymentSession: (...args: unknown[]) =>
    createCheckoutPaymentSession(...args),
  createDirectPayment: vi.fn(),
  getCheckoutPaymentSession: vi.fn(),
  updateCheckoutPaymentSession: vi.fn(),
}));

vi.mock("@/lib/data/installments", () => ({
  startInstallmentsPayment: vi.fn(),
}));

// The programs are read through the page's route, so the browser's fetch is stubbed.
const fetchMock = vi.fn();

import { PaymentSection } from "@/components/checkout/PaymentSection";

const installments = {
  id: "pm_installments",
  name: "Installments",
  description: null,
  type: "installments",
  session_required: true,
  source_required: false,
  public_preferences: {},
} as unknown as PaymentMethod;

function cartWith(amount: string): Cart {
  return {
    id: "cart_abc123",
    currency: "RUB",
    amount_due: amount,
    payment_methods: [installments],
    shipping_address: null,
    billing_address: null,
    shipping_eq_billing_address: true,
  } as unknown as Cart;
}

function renderWith(cart: Cart) {
  return render(
    <PaymentSection
      cart={cart}
      countries={[]}
      isAuthenticated={false}
      fetchStates={vi.fn().mockResolvedValue([])}
      onUpdateBillingAddress={vi.fn().mockResolvedValue(cart)}
      onPaymentComplete={vi.fn().mockResolvedValue(true)}
      processing={false}
      setProcessing={vi.fn()}
    />,
  );
}

describe("PaymentSection with installments", () => {
  beforeEach(() => {
    createCheckoutPaymentSession.mockReset();
    fetchMock.mockReset();
    fetchMock.mockImplementation(async () => Response.json({ programs: [] }));
    vi.stubGlobal("fetch", fetchMock);
  });

  it("asks for the programs when the method is shown, and again when the total changes", async () => {
    const { rerender } = renderWith(cartWith("100.00"));
    expect(screen.getByText("installmentsDescription")).toBeTruthy();
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/installments/programs?cart=cart_abc123",
        expect.anything(),
      ),
    );

    rerender(
      <PaymentSection
        cart={cartWith("250.00")}
        countries={[]}
        isAuthenticated={false}
        fetchStates={vi.fn().mockResolvedValue([])}
        onUpdateBillingAddress={vi.fn()}
        onPaymentComplete={vi.fn()}
        processing={false}
        setProcessing={vi.fn()}
      />,
    );

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  });

  it.each([
    ["Stripe", { type: "stripe", session_required: true }],
    ["a direct method", { type: "check", session_required: false }],
  ])("asks for no programs for %s", async (_label, flags) => {
    const other = {
      id: "pm_other",
      name: "Other",
      description: null,
      source_required: false,
      public_preferences: {},
      ...flags,
    } as unknown as PaymentMethod;
    renderWith({ ...cartWith("100.00"), payment_methods: [other] } as Cart);

    await new Promise((done) => setTimeout(done, 0));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("creates no payment session when the method is shown or the total changes", () => {
    const { rerender } = renderWith(cartWith("100.00"));
    expect(screen.getByText("installmentsDescription")).toBeTruthy();

    rerender(
      <PaymentSection
        cart={cartWith("250.00")}
        countries={[]}
        isAuthenticated={false}
        fetchStates={vi.fn().mockResolvedValue([])}
        onUpdateBillingAddress={vi.fn()}
        onPaymentComplete={vi.fn()}
        processing={false}
        setProcessing={vi.fn()}
      />,
    );

    expect(createCheckoutPaymentSession).not.toHaveBeenCalled();
  });
});
