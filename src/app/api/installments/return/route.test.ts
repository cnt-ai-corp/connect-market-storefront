import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { GET } from "./route";

function request(cookieValue?: string): NextRequest {
  const headers: Record<string, string> = {};
  if (cookieValue !== undefined) {
    headers.cookie = `installment_return=${cookieValue}`;
  }
  return new NextRequest("https://market.example.com/api/installments/return", {
    headers,
  });
}

describe("GET /api/installments/return", () => {
  it("sends the buyer back to the checkout page named by the cookie", () => {
    const response = GET(request("us|en|cart_abc123|ps_xyz789"));

    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe(
      "/us/en/confirm-payment/cart_abc123?session=ps_xyz789",
    );
  });

  it("sends the buyer home when the cookie is missing", () => {
    const response = GET(request());

    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("/");
  });

  it("sends the buyer home when the cookie is damaged", () => {
    const response = GET(
      request("us|en|cart_abc123|ps_xyz789|https://evil.example"),
    );

    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("/");
  });

  it("never redirects off this site", () => {
    const response = GET(request("us|en|cart_abc123|ps_xyz789"));
    const location = response.headers.get("location") ?? "";

    expect(location.startsWith("/")).toBe(true);
    expect(location.startsWith("//")).toBe(false);
  });
});
