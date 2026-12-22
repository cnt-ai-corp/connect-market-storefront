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

import { confirmPaymentAndCompleteCart } from "@/lib/data/payment";

const PAGE_URL = "https://pay.example.com/contract/1";
const EXPIRES_AT = "2027-01-10T10:00:00Z";
const CLAIMED_AT = "2027-01-05T09:00:00Z";

function processingSession(externalData: Record<string, unknown> | undefined) {
  return {
    id: "ps_xyz789",
    status: "processing",
    payment_method: { type: "installments", session_required: true },
    external_data: externalData,
  };
}

function downPayment(overrides: Record<string, unknown> = {}) {
  return {
    amount: 2500000,
    expires_at: EXPIRES_AT,
    claimed_at: null,
    ...overrides,
  };
}

describe("confirmPaymentAndCompleteCart: down payment of an installments contract", () => {
  beforeEach(() => {
    mockClient.carts.complete.mockReset();
    mockClient.carts.paymentSessions.complete.mockReset();
  });

  it("returns the down payment, including the claim time, with the page address", async () => {
    mockClient.carts.paymentSessions.complete.mockResolvedValue(
      processingSession({
        down_payment: downPayment({ claimed_at: CLAIMED_AT }),
        redirect_url: PAGE_URL,
      }),
    );

    const result = await confirmPaymentAndCompleteCart("cart-1", "ps_xyz789");

    expect(result).toEqual({
      success: false,
      pending: true,
      status: "processing",
      downPayment: {
        amount: 2500000,
        expiresAt: EXPIRES_AT,
        claimedAt: CLAIMED_AT,
        state: "awaiting",
        pageUrl: PAGE_URL,
      },
    });
  });

  it("returns no down payment field when the amount is fractional", async () => {
    mockClient.carts.paymentSessions.complete.mockResolvedValue(
      processingSession({ down_payment: downPayment({ amount: 2500.5 }) }),
    );

    const result = await confirmPaymentAndCompleteCart("cart-1", "ps_xyz789");

    expect(result).not.toHaveProperty("downPayment");
  });

  it("returns no down payment field when the amount is zero", async () => {
    mockClient.carts.paymentSessions.complete.mockResolvedValue(
      processingSession({ down_payment: downPayment({ amount: 0 }) }),
    );

    const result = await confirmPaymentAndCompleteCart("cart-1", "ps_xyz789");

    expect(result).not.toHaveProperty("downPayment");
  });

  it("returns no down payment field when the amount is text", async () => {
    mockClient.carts.paymentSessions.complete.mockResolvedValue(
      processingSession({ down_payment: downPayment({ amount: "2500000" }) }),
    );

    const result = await confirmPaymentAndCompleteCart("cart-1", "ps_xyz789");

    expect(result).not.toHaveProperty("downPayment");
  });

  it("returns no page address when the redirect address is not https", async () => {
    mockClient.carts.paymentSessions.complete.mockResolvedValue(
      processingSession({
        down_payment: downPayment(),
        redirect_url: "http://pay.example.com/contract/1",
      }),
    );

    const result = await confirmPaymentAndCompleteCart("cart-1", "ps_xyz789");

    expect(result).toHaveProperty("downPayment");
    expect(
      (result as { downPayment?: { pageUrl?: string } }).downPayment?.pageUrl,
    ).toBeUndefined();
  });

  it("passes the not_received state on", async () => {
    mockClient.carts.paymentSessions.complete.mockResolvedValue(
      processingSession({
        down_payment: downPayment({ state: "not_received" }),
      }),
    );

    const result = await confirmPaymentAndCompleteCart("cart-1", "ps_xyz789");

    expect(result).toHaveProperty("downPayment.state", "not_received");
  });

  it("treats an unknown or empty state as awaiting", async () => {
    mockClient.carts.paymentSessions.complete.mockResolvedValue(
      processingSession({ down_payment: downPayment({ state: "" }) }),
    );

    const result = await confirmPaymentAndCompleteCart("cart-1", "ps_xyz789");

    expect(result).toHaveProperty("downPayment.state", "awaiting");
  });
});
