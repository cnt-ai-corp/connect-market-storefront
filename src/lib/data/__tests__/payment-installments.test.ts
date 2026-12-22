import { beforeEach, describe, expect, it, vi } from "vitest";

const mockClient = {
  carts: {
    complete: vi.fn(),
    paymentSessions: {
      complete: vi.fn(),
      create: vi.fn(),
    },
  },
};

vi.mock("@/lib/spree", () => ({
  getClient: () => mockClient,
  getClientForSurface: () => mockClient,
  cacheTagSuffix: () => "",
  getCartOptions: vi.fn().mockResolvedValue({}),
  getLocaleOptions: async () => ({ country: "ru", locale: "ru" }),
  requireCartId: vi.fn().mockResolvedValue("cart-1"),
}));

vi.mock("next/cache", () => ({
  updateTag: vi.fn(),
}));

vi.mock("@/lib/data/checkout", () => ({
  resolveSurfaceForCart: async () => "dtc",
  resolveSurfaceForCartVerified: async () => "dtc",
  getCompletedOrder: async () => null,
}));

vi.mock("@/lib/data/cart", () => ({
  getCart: async () => ({ id: "cart-1", current_step: "payment" }),
}));

vi.mock("@/lib/data/utils", () => ({
  actionError: async (key: string) => key,
  errorText: async (_error: unknown, key: string) => key,
  actionResult: vi.fn(async () => ({ success: true })),
}));

import { startInstallmentsPayment } from "@/lib/data/installments";
import { confirmPaymentAndCompleteCart } from "@/lib/data/payment";
import { actionResult } from "@/lib/data/utils";

function sessionWith(status: string, type: string) {
  return {
    id: "ps_xyz789",
    status,
    payment_method: { type, session_required: true },
  };
}

describe("confirmPaymentAndCompleteCart for installments", () => {
  beforeEach(() => {
    mockClient.carts.complete.mockReset();
    mockClient.carts.complete.mockResolvedValue({ id: "cart-1" });
    mockClient.carts.paymentSessions.complete.mockReset();
  });

  it.each(["pending", "processing", "some-new-status"])(
    "reports %s as pending and does not complete the cart",
    async (status) => {
      mockClient.carts.paymentSessions.complete.mockResolvedValue(
        sessionWith(status, "installments"),
      );

      const result = await confirmPaymentAndCompleteCart("cart-1", "ps_xyz789");

      expect(result).toEqual({ success: false, pending: true, status });
      expect(mockClient.carts.complete).not.toHaveBeenCalled();
    },
  );

  it.each(["failed", "canceled", "expired"])(
    "returns %s to checkout with the not-placed message",
    async (status) => {
      mockClient.carts.paymentSessions.complete.mockResolvedValue(
        sessionWith(status, "installments"),
      );

      const result = await confirmPaymentAndCompleteCart("cart-1", "ps_xyz789");

      expect(result).toEqual({
        success: false,
        error: "installmentsNotPlaced",
      });
      expect(mockClient.carts.complete).not.toHaveBeenCalled();
    },
  );

  it("completes the order once the installments session is completed", async () => {
    mockClient.carts.paymentSessions.complete.mockResolvedValue(
      sessionWith("completed", "installments"),
    );

    const result = await confirmPaymentAndCompleteCart("cart-1", "ps_xyz789");

    expect(result.success).toBe(true);
    expect(mockClient.carts.complete).toHaveBeenCalled();
  });

  it("still completes a Stripe order whose session is pending", async () => {
    mockClient.carts.paymentSessions.complete.mockResolvedValue(
      sessionWith("pending", "stripe"),
    );

    const result = await confirmPaymentAndCompleteCart("cart-1", "ps_xyz789");

    expect(result.success).toBe(true);
    expect(mockClient.carts.complete).toHaveBeenCalled();
  });

  it("still reports a failed Stripe session as a payment error", async () => {
    mockClient.carts.paymentSessions.complete.mockResolvedValue(
      sessionWith("failed", "stripe"),
    );

    const result = await confirmPaymentAndCompleteCart("cart-1", "ps_xyz789");

    expect(result).toEqual({
      success: false,
      error: "paymentNotSuccessful",
    });
    expect(mockClient.carts.complete).not.toHaveBeenCalled();
  });
});

describe("startInstallmentsPayment", () => {
  it("sends only the program to the marketplace, never an amount, markup or commission", async () => {
    mockClient.carts.paymentSessions.create.mockResolvedValue({
      id: "ps_abc123",
      external_data: { redirect_url: "https://pay.example/session" },
    });
    vi.mocked(actionResult).mockImplementationOnce((async (
      fn: () => Promise<unknown>,
    ) => ({
      success: true,
      ...((await fn()) as object),
    })) as never);

    const result = await startInstallmentsPayment(
      "cart_abc123",
      "pm_1",
      "bnpl",
    );

    expect(result.success).toBe(true);
    expect(mockClient.carts.paymentSessions.create).toHaveBeenCalledWith(
      "cart-1",
      { payment_method_id: "pm_1", external_data: { program: "bnpl" } },
      {},
    );
  });
});
