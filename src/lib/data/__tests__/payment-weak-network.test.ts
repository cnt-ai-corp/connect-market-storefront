import { beforeEach, describe, expect, it, vi } from "vitest";

const mockClient = {
  carts: {
    get: vi.fn(),
    complete: vi.fn(),
    paymentSessions: {
      complete: vi.fn(),
      get: vi.fn(),
    },
  },
  orders: {
    get: vi.fn(),
  },
};

vi.mock("@/lib/spree", () => ({
  getClient: () => mockClient,
  getLocaleOptions: async () => ({ locale: "en", country: "us" }),
  getClientForSurface: () => mockClient,
  cacheTagSuffix: () => "",
  DEFAULT_SURFACE: "dtc",
  isWholesaleEnabled: vi.fn().mockReturnValue(false),
  getCartToken: vi.fn().mockResolvedValue("order-token-123"),
  getCartId: vi.fn().mockResolvedValue("cart-1"),
  getAccessToken: vi.fn().mockResolvedValue(undefined),
  setCartCookies: vi.fn(),
  clearCartCookies: vi.fn(),
  getCartOptions: vi.fn().mockResolvedValue({
    spreeToken: "order-token-123",
    token: undefined,
  }),
  requireCartId: vi.fn().mockResolvedValue("cart-1"),
}));

vi.mock("next/cache", () => ({
  updateTag: vi.fn(),
}));

vi.mock("@/lib/data/checkout", () => ({
  resolveSurfaceForCart: vi.fn(async () => "dtc"),
  resolveSurfaceForCartVerified: vi.fn(async () => "dtc"),
  getCompletedOrder: vi.fn(async () => null),
}));

import {
  getCompletedOrder,
  resolveSurfaceForCartVerified,
} from "@/lib/data/checkout";
import { confirmPaymentAndCompleteCart } from "@/lib/data/payment";

const UNKNOWN = { success: false, pending: true, status: "unknown" };

function statusError(status: number) {
  return Object.assign(new Error(`status ${status}`), { status });
}

function session(status: string, type: string) {
  return {
    id: "ps_xyz789",
    status,
    payment_method: { type, session_required: true },
  };
}

describe("confirmPaymentAndCompleteCart when the order itself fails", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockClient.carts.get.mockResolvedValue({
      id: "cart-1",
      current_step: "payment",
    });
    vi.mocked(resolveSurfaceForCartVerified).mockResolvedValue("dtc");
    vi.mocked(getCompletedOrder).mockResolvedValue(null);
    mockClient.carts.paymentSessions.complete.mockResolvedValue(
      session("completed", "stripe"),
    );
  });

  it.each([
    ["a network TypeError", new TypeError("fetch failed")],
    ["a 503", statusError(503)],
  ])(
    "gives pending/unknown for %s when completing the order, for a Stripe session",
    async (_label, error) => {
      mockClient.carts.complete.mockRejectedValue(error);

      const result = await confirmPaymentAndCompleteCart("cart-1", "ps_xyz789");

      expect(result).toEqual(UNKNOWN);
    },
  );

  it("keeps the old error when the order is refused with a 422 for a Stripe session", async () => {
    mockClient.carts.complete.mockRejectedValue(statusError(422));

    const result = await confirmPaymentAndCompleteCart("cart-1", "ps_xyz789");

    expect(result).toEqual({ success: false, error: "status 422" });
  });

  it("gives pending/unknown when the installments session is read as open after a 422, even if completed", async () => {
    mockClient.carts.paymentSessions.complete.mockRejectedValue(
      statusError(422),
    );
    mockClient.carts.paymentSessions.get.mockResolvedValue(
      session("completed", "installments"),
    );

    const result = await confirmPaymentAndCompleteCart("cart-1", "ps_xyz789");

    expect(result).toEqual(UNKNOWN);
    expect(mockClient.carts.complete).not.toHaveBeenCalled();
  });
});

describe("confirmPaymentAndCompleteCart when the outcome is unknown", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockClient.carts.get.mockResolvedValue({
      id: "cart-1",
      current_step: "payment",
    });
    vi.mocked(resolveSurfaceForCartVerified).mockResolvedValue("dtc");
    vi.mocked(getCompletedOrder).mockResolvedValue(null);
  });

  it.each([
    ["a network TypeError", new TypeError("fetch failed")],
    ["a timeout", Object.assign(new Error("slow"), { name: "TimeoutError" })],
    ["an abort", Object.assign(new Error("gone"), { name: "AbortError" })],
    ["a 429", statusError(429)],
    ["a 503", statusError(503)],
  ])(
    "gives pending/unknown for %s when the session is completed",
    async (_label, error) => {
      mockClient.carts.paymentSessions.complete.mockRejectedValue(error);

      const result = await confirmPaymentAndCompleteCart("cart-1", "ps_xyz789");

      expect(result).toEqual(UNKNOWN);
      expect(mockClient.carts.complete).not.toHaveBeenCalled();
    },
  );

  it("gives pending/unknown when the surface could not be verified", async () => {
    vi.mocked(resolveSurfaceForCartVerified).mockResolvedValue("unverified");

    const result = await confirmPaymentAndCompleteCart("cart-1", "ps_xyz789");

    expect(result).toEqual(UNKNOWN);
    expect(mockClient.carts.paymentSessions.complete).not.toHaveBeenCalled();
  });

  it("keeps the old answer when a redirect result is present", async () => {
    mockClient.carts.paymentSessions.complete.mockRejectedValue(
      new TypeError("fetch failed"),
    );

    const result = await confirmPaymentAndCompleteCart(
      "cart-1",
      "ps_xyz789",
      undefined,
      "redirect-result",
      "ps_adyen",
    );

    expect(result).toEqual({
      success: false,
      error: expect.any(String),
    });
    expect(result).not.toHaveProperty("pending");
  });

  it("gives pending/unknown when an installments order is signed but the order does not complete", async () => {
    mockClient.carts.paymentSessions.complete.mockResolvedValue(
      session("completed", "installments"),
    );
    mockClient.carts.complete.mockRejectedValue(statusError(422));

    const result = await confirmPaymentAndCompleteCart("cart-1", "ps_xyz789");

    expect(result).toEqual(UNKNOWN);
  });

  it("gives pending/unknown when the cart cannot be read and no order is found", async () => {
    mockClient.carts.get.mockRejectedValue(new Error("Not found"));

    const result = await confirmPaymentAndCompleteCart("cart-1", "ps_xyz789");

    expect(result).toEqual(UNKNOWN);
    expect(mockClient.carts.complete).not.toHaveBeenCalled();
  });

  it("gives pending/unknown when the cart is unreadable and the order read fails", async () => {
    mockClient.carts.get.mockRejectedValue(new Error("Not found"));
    vi.mocked(getCompletedOrder).mockRejectedValue(new Error("boom"));

    const result = await confirmPaymentAndCompleteCart("cart-1", "ps_xyz789");

    expect(result).toEqual(UNKNOWN);
  });

  it("gives pending/unknown when a 422 hides an installments session that is still pending", async () => {
    mockClient.carts.paymentSessions.complete.mockRejectedValue(
      statusError(422),
    );
    mockClient.carts.paymentSessions.get.mockResolvedValue(
      session("pending", "installments"),
    );

    const result = await confirmPaymentAndCompleteCart("cart-1", "ps_xyz789");

    expect(result).toEqual(UNKNOWN);
    expect(mockClient.carts.complete).not.toHaveBeenCalled();
  });

  it("keeps the old error for a 422 on a Stripe session", async () => {
    mockClient.carts.paymentSessions.complete.mockRejectedValue(
      statusError(422),
    );
    mockClient.carts.paymentSessions.get.mockResolvedValue(
      session("pending", "stripe"),
    );

    const result = await confirmPaymentAndCompleteCart("cart-1", "ps_xyz789");

    expect(result).toEqual({ success: false, error: "status 422" });
  });

  it("gives pending/unknown when the session cannot be read because of the network", async () => {
    mockClient.carts.paymentSessions.complete.mockRejectedValue(
      statusError(422),
    );
    mockClient.carts.paymentSessions.get.mockRejectedValue(
      new TypeError("fetch failed"),
    );

    const result = await confirmPaymentAndCompleteCart("cart-1", "ps_xyz789");

    expect(result).toEqual(UNKNOWN);
  });

  it("still reports a failed installments session as not placed", async () => {
    mockClient.carts.paymentSessions.complete.mockResolvedValue(
      session("failed", "installments"),
    );

    const result = await confirmPaymentAndCompleteCart("cart-1", "ps_xyz789");

    expect(result).toEqual({
      success: false,
      error: expect.any(String),
    });
    expect(result).not.toHaveProperty("pending");
    expect(mockClient.carts.complete).not.toHaveBeenCalled();
  });
});
