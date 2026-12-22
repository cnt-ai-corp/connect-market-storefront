import { describe, expect, it } from "vitest";
import {
  decodeInstallmentReturn,
  encodeInstallmentReturn,
  installmentReturnPath,
  isHttpsUrl,
} from "@/lib/connect-market/installments";

const valid = {
  country: "us",
  locale: "en",
  cartId: "cart_abc123",
  sessionId: "ps_xyz789",
};

describe("installment return cookie", () => {
  it("round-trips a valid return", () => {
    const encoded = encodeInstallmentReturn(valid);
    expect(encoded).not.toBeNull();
    expect(decodeInstallmentReturn(encoded ?? undefined)).toEqual(valid);
  });

  it("is missing when no cookie was sent", () => {
    expect(decodeInstallmentReturn(undefined)).toBeNull();
    expect(decodeInstallmentReturn("")).toBeNull();
  });

  it("is rejected when any single field has the wrong format", () => {
    const bad = [
      "USA|en|cart_abc123|ps_xyz789",
      "us|english|cart_abc123|ps_xyz789",
      "us|en|order_abc123|ps_xyz789",
      "us|en|cart_abc123|cart_xyz789",
      "us|en|cart_ab/c|ps_xyz789",
      "us|en|cart_abc123",
      "us|en|cart_abc123|ps_xyz789|extra",
      "us|en|cart_abc123|ps_xyz789; Path=/",
    ];
    for (const value of bad) {
      expect(decodeInstallmentReturn(value)).toBeNull();
    }
  });

  it("refuses to encode a field with the wrong format", () => {
    expect(encodeInstallmentReturn({ ...valid, cartId: "../cart" })).toBeNull();
  });

  it("builds a relative return path on this site", () => {
    expect(installmentReturnPath(valid)).toBe(
      "/us/en/confirm-payment/cart_abc123?session=ps_xyz789",
    );
  });
});

describe("isHttpsUrl", () => {
  it("accepts an https address", () => {
    expect(isHttpsUrl("https://pay.example.com/sign")).toBe(true);
  });

  it("refuses plain http, scripts, relative and broken addresses", () => {
    for (const value of [
      "http://pay.example.com",
      "javascript:alert(1)",
      "/relative",
      "not a url",
      "",
      undefined,
      42,
    ]) {
      expect(isHttpsUrl(value)).toBe(false);
    }
  });
});
