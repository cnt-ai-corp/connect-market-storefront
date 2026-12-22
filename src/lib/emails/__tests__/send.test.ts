import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { sendMock } = vi.hoisted(() => ({ sendMock: vi.fn() }));

vi.mock("resend", () => ({
  Resend: class {
    emails = { send: sendMock };
  },
}));

vi.mock("@/lib/store", () => ({
  getStoreEmailFrom: () => "orders@shop.example",
  isStoreEmailFromFallback: () => false,
}));

import { sendEmail } from "@/lib/emails/send";

const element = createElement("p", null, "Thanks for your order");

describe("sendEmail", () => {
  beforeEach(() => {
    sendMock.mockReset().mockResolvedValue({ error: null });
    vi.stubEnv("RESEND_API_KEY", "re_test_key");
    vi.spyOn(console, "log").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("sends a real address through Resend", async () => {
    await sendEmail({
      to: "ada@shop.example",
      subject: "Order",
      react: element,
    });

    expect(sendMock).toHaveBeenCalledTimes(1);
    expect(sendMock.mock.calls[0][0]).toMatchObject({
      to: "ada@shop.example",
      subject: "Order",
    });
  });

  it("skips a synthetic address without calling Resend", async () => {
    await sendEmail({
      to: "guest-1f2e3d4c@no-email.id.cnt.me",
      subject: "Order",
      react: element,
    });

    expect(sendMock).not.toHaveBeenCalled();
  });

  it("skips a synthetic address without logging a dev preview", async () => {
    vi.stubEnv("RESEND_API_KEY", "");

    await sendEmail({
      to: "1234567@cnt.me",
      subject: "Order",
      react: element,
    });

    expect(sendMock).not.toHaveBeenCalled();
    expect(console.log).not.toHaveBeenCalled();
  });
});
