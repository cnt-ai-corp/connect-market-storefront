import { beforeEach, describe, expect, it, vi } from "vitest";

const setCookie = vi.fn();
vi.mock("next/headers", () => ({
  cookies: async () => ({ set: setCookie }),
}));

vi.mock("@/lib/spree", () => ({
  getLocaleOptions: async () => ({ locale: "en", country: "us" }),
}));

const createCheckoutPaymentSession = vi.fn();
vi.mock("@/lib/data/payment", () => ({
  createCheckoutPaymentSession: (...args: unknown[]) =>
    createCheckoutPaymentSession(...args),
}));

vi.mock("@/lib/data/utils", () => ({
  actionError: async (key: string) => key,
}));

import { startInstallmentsPayment } from "@/lib/data/installments";

describe("startInstallmentsPayment", () => {
  beforeEach(() => {
    setCookie.mockReset();
    createCheckoutPaymentSession.mockReset();
  });

  it("creates the session for the chosen program, writes the return cookie, and returns the page to open", async () => {
    createCheckoutPaymentSession.mockResolvedValue({
      success: true,
      session: {
        id: "ps_xyz789",
        external_data: { redirect_url: "https://pay.example.com/sign/1" },
      },
    });

    const result = await startInstallmentsPayment(
      "cart_abc123",
      "pm_1",
      "bnpl",
    );

    expect(result).toEqual({
      success: true,
      redirectUrl: "https://pay.example.com/sign/1",
    });
    expect(createCheckoutPaymentSession).toHaveBeenCalledWith(
      "cart_abc123",
      "pm_1",
      { program: "bnpl" },
    );
    expect(setCookie).toHaveBeenCalledWith(
      "installment_return",
      "us|en|cart_abc123|ps_xyz789",
      {
        httpOnly: true,
        secure: true,
        sameSite: "lax",
        path: "/api/installments",
        maxAge: 1209600,
      },
    );
  });

  it("passes the second program on as the session's program, not the first", async () => {
    createCheckoutPaymentSession.mockResolvedValue({
      success: true,
      session: {
        id: "ps_xyz789",
        external_data: { redirect_url: "https://pay.example.com/sign/2" },
      },
    });

    await startInstallmentsPayment("cart_abc123", "pm_1", "murabaha");

    expect(createCheckoutPaymentSession).toHaveBeenCalledTimes(1);
    expect(createCheckoutPaymentSession.mock.calls[0][2]).toEqual({
      program: "murabaha",
    });
  });

  it.each([
    ["an upper-case code", "BNPL"],
    ["a code with a digit", "bnpl6"],
    ["an empty code", ""],
    ["a code longer than 20 letters", "a".repeat(21)],
    ["a number", 5],
    ["an object", { program: "bnpl" }],
  ])("refuses %s before any session is created", async (_label, program) => {
    const result = await startInstallmentsPayment(
      "cart_abc123",
      "pm_1",
      program as string,
    );

    expect(result).toEqual({
      success: false,
      error: "installmentsUnavailable",
    });
    expect(createCheckoutPaymentSession).not.toHaveBeenCalled();
    expect(setCookie).not.toHaveBeenCalled();
  });

  it("writes no cookie and opens nothing when the address is not https", async () => {
    createCheckoutPaymentSession.mockResolvedValue({
      success: true,
      session: {
        id: "ps_xyz789",
        external_data: { redirect_url: "http://pay.example.com/sign" },
      },
    });

    const result = await startInstallmentsPayment(
      "cart_abc123",
      "pm_1",
      "bnpl",
    );

    expect(result.success).toBe(false);
    expect(setCookie).not.toHaveBeenCalled();
  });

  it("passes a session error back and writes no cookie", async () => {
    createCheckoutPaymentSession.mockResolvedValue({
      success: false,
      error: "Out of stock",
    });

    const result = await startInstallmentsPayment(
      "cart_abc123",
      "pm_1",
      "bnpl",
    );

    expect(result).toEqual({ success: false, error: "Out of stock" });
    expect(setCookie).not.toHaveBeenCalled();
  });
});
