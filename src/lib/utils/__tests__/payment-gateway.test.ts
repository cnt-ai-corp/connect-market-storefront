import { describe, expect, it } from "vitest";
import {
  createsPaymentSession,
  isInstallmentsMethod,
  resolveGatewayId,
} from "@/lib/utils/payment-gateway";

describe("installments gateway", () => {
  it("maps the installments method type to its gateway", () => {
    expect(resolveGatewayId("installments")).toBe("installments");
  });

  it("recognises an installments method only when it needs a session", () => {
    expect(
      isInstallmentsMethod({ type: "installments", session_required: true }),
    ).toBe(true);
    expect(
      isInstallmentsMethod({ type: "stripe", session_required: true }),
    ).toBe(false);
  });

  it("creates no session on selection for installments", () => {
    expect(
      createsPaymentSession({ type: "installments", session_required: true }),
    ).toBe(false);
  });

  it("keeps creating a session on selection for Stripe, Adyen and PayPal", () => {
    for (const type of ["stripe", "adyen", "paypal_checkout"]) {
      expect(createsPaymentSession({ type, session_required: true })).toBe(
        true,
      );
    }
  });

  it("treats direct_to_seller as a direct method", () => {
    const method = { type: "direct_to_seller", session_required: false };
    expect(isInstallmentsMethod(method)).toBe(false);
    expect(createsPaymentSession(method)).toBe(false);
  });
});
