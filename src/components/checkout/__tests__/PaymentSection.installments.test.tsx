import type { Cart, PaymentMethod } from "@spree/sdk";
import { render, screen } from "@testing-library/react";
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
