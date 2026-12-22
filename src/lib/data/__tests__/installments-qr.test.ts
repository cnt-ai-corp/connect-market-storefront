import { beforeEach, describe, expect, it, vi } from "vitest";

const setCookie = vi.fn();
vi.mock("next/headers", () => ({
  cookies: async () => ({ set: setCookie }),
}));

const mockLocale = { locale: "ru", country: "ru" };
vi.mock("@/lib/spree", () => ({
  getLocaleOptions: async () => mockLocale,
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

const QR_URL = "https://qr.example.com/q/abc";
const REDIRECT_URL = "https://pay.example.com/sign/1";

function sessionWith(externalData: Record<string, unknown>) {
  return {
    success: true,
    session: { id: "ps_xyz789", external_data: externalData },
  };
}

describe("startInstallmentsPayment: wait page for the QR code", () => {
  beforeEach(() => {
    setCookie.mockReset();
    createCheckoutPaymentSession.mockReset();
    mockLocale.locale = "ru";
    mockLocale.country = "ru";
  });

  it("returns the checkout wait page for Russian with a QR address", async () => {
    createCheckoutPaymentSession.mockResolvedValue(
      sessionWith({ redirect_url: REDIRECT_URL, qr_url: QR_URL }),
    );

    const result = await startInstallmentsPayment(
      "cart_abc123",
      "pm_1",
      "bnpl",
    );

    expect(result).toEqual({
      success: true,
      redirectUrl: REDIRECT_URL,
      waitUrl: "/ru/ru/confirm-payment/cart_abc123?session=ps_xyz789",
    });
  });

  it("returns no wait page for English, even with a QR address", async () => {
    mockLocale.locale = "en";
    mockLocale.country = "us";
    createCheckoutPaymentSession.mockResolvedValue(
      sessionWith({ redirect_url: REDIRECT_URL, qr_url: QR_URL }),
    );

    const result = await startInstallmentsPayment(
      "cart_abc123",
      "pm_1",
      "bnpl",
    );

    expect(result).not.toHaveProperty("waitUrl");
  });

  it("returns no wait page without a QR address", async () => {
    createCheckoutPaymentSession.mockResolvedValue(
      sessionWith({ redirect_url: REDIRECT_URL }),
    );

    const result = await startInstallmentsPayment(
      "cart_abc123",
      "pm_1",
      "bnpl",
    );

    expect(result).not.toHaveProperty("waitUrl");
  });

  it("never sends the QR address to the browser", async () => {
    createCheckoutPaymentSession.mockResolvedValue(
      sessionWith({ redirect_url: REDIRECT_URL, qr_url: QR_URL }),
    );

    const result = await startInstallmentsPayment(
      "cart_abc123",
      "pm_1",
      "bnpl",
    );

    expect(JSON.stringify(result)).not.toContain(QR_URL);
  });
});
