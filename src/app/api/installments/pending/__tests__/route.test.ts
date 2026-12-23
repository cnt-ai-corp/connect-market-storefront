import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const getCheckoutPaymentSession = vi.fn();
vi.mock("@/lib/data/payment", () => ({
  getCheckoutPaymentSession: (...args: unknown[]) =>
    getCheckoutPaymentSession(...args),
}));

import { GET } from "../route";

const CART = "cart_abc123";
const SESSION = "ps_xyz789";

function request(cart: string | null, cookie?: string): NextRequest {
  const query = cart === null ? "" : `?cart=${cart}`;
  const headers: Record<string, string> = {};
  if (cookie !== undefined) headers.cookie = `installment_return=${cookie}`;
  return new NextRequest(
    `https://market.example.com/api/installments/pending${query}`,
    { headers },
  );
}

const VALID_COOKIE = `ru|ru|${CART}|${SESSION}`;

describe("GET /api/installments/pending", () => {
  beforeEach(() => {
    getCheckoutPaymentSession.mockReset();
  });

  it("answers no path when the cookie is missing, without asking the server", async () => {
    const response = await GET(request(CART));

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(await response.json()).toEqual({ path: null });
    expect(getCheckoutPaymentSession).not.toHaveBeenCalled();
  });

  it("answers no path when the cookie names another cart, without asking the server", async () => {
    const response = await GET(request(CART, `ru|ru|cart_other999|${SESSION}`));

    expect(await response.json()).toEqual({ path: null });
    expect(getCheckoutPaymentSession).not.toHaveBeenCalled();
  });

  it("answers the confirm-payment path while the payment is processing", async () => {
    getCheckoutPaymentSession.mockResolvedValue({
      success: true,
      session: { status: "processing" },
    });

    const response = await GET(request(CART, VALID_COOKIE));

    expect(getCheckoutPaymentSession).toHaveBeenCalledWith(CART, SESSION);
    expect(await response.json()).toEqual({
      path: "/ru/ru/confirm-payment/cart_abc123?session=ps_xyz789",
    });
  });

  it.each(["pending", "completed", "canceled", "expired", "failed"])(
    "answers no path when the payment is %s",
    async (status) => {
      getCheckoutPaymentSession.mockResolvedValue({
        success: true,
        session: { status },
      });

      const response = await GET(request(CART, VALID_COOKIE));

      expect(await response.json()).toEqual({ path: null });
    },
  );

  it("answers 503 with no body when the payment read fails", async () => {
    getCheckoutPaymentSession.mockResolvedValue({
      success: false,
      error: "boom",
    });

    const response = await GET(request(CART, VALID_COOKIE));

    expect(response.status).toBe(503);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(await response.text()).toBe("");
  });

  it("answers 400 for a malformed cart address", async () => {
    const response = await GET(request("not-a-cart", VALID_COOKIE));

    expect(response.status).toBe(400);
    expect(getCheckoutPaymentSession).not.toHaveBeenCalled();
  });

  it("answers 400 when the cart address is missing", async () => {
    const response = await GET(request(null, VALID_COOKIE));

    expect(response.status).toBe(400);
    expect(getCheckoutPaymentSession).not.toHaveBeenCalled();
  });
});
