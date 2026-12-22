import { beforeEach, describe, expect, it, vi } from "vitest";

const create = vi.fn();
const mockClient = {
  carts: {
    paymentSessions: { create },
  },
};

vi.mock("@/lib/spree", () => ({
  getClient: () => mockClient,
  getClientForSurface: () => mockClient,
  cacheTagSuffix: () => "",
  getCartOptions: vi.fn().mockResolvedValue({ spreeToken: "tok" }),
  requireCartId: vi.fn().mockResolvedValue("cart_abc123"),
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
  getCart: async () => null,
}));

vi.mock("@/lib/data/utils", () => ({
  actionError: async (key: string) => key,
  errorText: async (_error: unknown, key: string) => key,
  actionResult: async (fn: () => Promise<unknown>) => ({
    success: true,
    ...((await fn()) as object),
  }),
}));

import { createCheckoutPaymentSession } from "@/lib/data/payment";

describe("createCheckoutPaymentSession", () => {
  beforeEach(() => {
    create.mockReset();
    create.mockResolvedValue({ id: "ps_1" });
  });

  it("sends the installment program as external_data to the API", async () => {
    await createCheckoutPaymentSession("cart_abc123", "pm_inst", {
      program: "murabaha",
    });

    expect(create).toHaveBeenCalledWith(
      "cart_abc123",
      {
        payment_method_id: "pm_inst",
        external_data: { program: "murabaha" },
      },
      { spreeToken: "tok" },
    );
  });

  it("sends no external_data when none is given, as for Stripe", async () => {
    await createCheckoutPaymentSession("cart_abc123", "pm_stripe");

    expect(create).toHaveBeenCalledTimes(1);
    const body = create.mock.calls[0][1];
    expect(body).toEqual({ payment_method_id: "pm_stripe" });
    expect("external_data" in body).toBe(false);
  });
});
