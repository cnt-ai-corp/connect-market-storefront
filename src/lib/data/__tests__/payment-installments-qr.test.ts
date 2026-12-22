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

const QR_URL = "https://qr.example.com/q/abc";
const PAGE_URL = "https://pay.example.com/sign/1";

function pendingSession(externalData: Record<string, unknown> | undefined) {
  return {
    id: "ps_xyz789",
    status: "pending",
    payment_method: { type: "installments", session_required: true },
    external_data: externalData,
  };
}

describe("confirmPaymentAndCompleteCart: QR code of a waiting installments contract", () => {
  beforeEach(() => {
    mockClient.carts.complete.mockReset();
    mockClient.carts.paymentSessions.complete.mockReset();
  });

  it("returns the QR address and the page address when the server shows the QR", async () => {
    mockClient.carts.paymentSessions.complete.mockResolvedValue(
      pendingSession({
        qr_url: QR_URL,
        redirect_url: PAGE_URL,
        awaiting_customer: true,
      }),
    );

    const result = await confirmPaymentAndCompleteCart("cart-1", "ps_xyz789");

    expect(result).toEqual({
      success: false,
      pending: true,
      status: "pending",
      installment: {
        qrUrl: QR_URL,
        pageUrl: PAGE_URL,
        awaitingCustomer: true,
      },
    });
  });

  it("returns no installment field when the session has no QR address", async () => {
    mockClient.carts.paymentSessions.complete.mockResolvedValue(
      pendingSession({ redirect_url: PAGE_URL, awaiting_customer: true }),
    );

    const result = await confirmPaymentAndCompleteCart("cart-1", "ps_xyz789");

    expect(result).toEqual({
      success: false,
      pending: true,
      status: "pending",
    });
    expect(result).not.toHaveProperty("installment");
  });

  it("returns no installment field when the QR address is not https", async () => {
    mockClient.carts.paymentSessions.complete.mockResolvedValue(
      pendingSession({
        qr_url: "http://qr.example.com/q/abc",
        redirect_url: PAGE_URL,
        awaiting_customer: true,
      }),
    );

    const result = await confirmPaymentAndCompleteCart("cart-1", "ps_xyz789");

    expect(result).not.toHaveProperty("installment");
  });

  it("returns no installment field when the session has no external data", async () => {
    mockClient.carts.paymentSessions.complete.mockResolvedValue(
      pendingSession(undefined),
    );

    const result = await confirmPaymentAndCompleteCart("cart-1", "ps_xyz789");

    expect(result).not.toHaveProperty("installment");
  });
});
