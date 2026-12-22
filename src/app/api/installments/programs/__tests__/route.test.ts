import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const listInstallmentPrograms = vi.fn();
vi.mock("@/lib/data/installments", () => ({
  listInstallmentPrograms: (...args: unknown[]) =>
    listInstallmentPrograms(...args),
}));

import { GET } from "../route";

function request(query: string): NextRequest {
  return new NextRequest(
    `https://market.example.com/api/installments/programs${query}`,
  );
}

const PROGRAM = {
  program: "bnpl",
  title: "Первая программа",
  subtitle: "Подзаголовок",
  example: {
    planTitle: "План",
    downPayment: 0,
    markup: 0,
    totalAmount: 1000,
    schedule: [],
  },
};

describe("GET /api/installments/programs", () => {
  beforeEach(() => {
    listInstallmentPrograms.mockReset();
  });

  it("answers the programs of the cart named in the address", async () => {
    listInstallmentPrograms.mockResolvedValue([PROGRAM]);

    const response = await GET(request("?cart=cart_abc123"));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ programs: [PROGRAM] });
    expect(listInstallmentPrograms).toHaveBeenCalledWith("cart_abc123");
  });

  it("answers an empty list when the cart has no programs", async () => {
    listInstallmentPrograms.mockResolvedValue([]);

    const response = await GET(request("?cart=cart_abc123"));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ programs: [] });
  });

  it("answers 503 with no body when the programs could not be read", async () => {
    listInstallmentPrograms.mockResolvedValue(null);

    const response = await GET(request("?cart=cart_abc123"));

    expect(response.status).toBe(503);
    expect(await response.text()).toBe("");
  });

  it.each([
    ["no cart parameter", "?"],
    ["an empty cart parameter", "?cart="],
    ["a cart number with a bad character", "?cart=cart_abc%2F..%2Fx"],
    ["a cart number without the prefix", "?cart=abc123"],
    ["a cart number that is too long", `?cart=cart_${"a".repeat(65)}`],
  ])("answers 400 and reads nothing for %s", async (_name, query) => {
    const response = await GET(request(query));

    expect(response.status).toBe(400);
    expect(listInstallmentPrograms).not.toHaveBeenCalled();
  });

  it.each([
    ["a list", "?cart=cart_abc123", 200],
    ["a bad cart number", "?cart=x", 400],
    ["a failed read", "?cart=cart_abc123", 503],
  ])("marks %s as not cacheable", async (_name, query, status) => {
    listInstallmentPrograms.mockResolvedValue(status === 503 ? null : []);

    const response = await GET(request(query));

    expect(response.status).toBe(status);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });
});
