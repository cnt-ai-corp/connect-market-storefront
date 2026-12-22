import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/spree", () => ({
  getConfig: () => ({
    baseUrl: "https://market.example.com",
    publishableKey: "pk_test",
  }),
}));

import { POST } from "../route";

const VALID = { items: [{ variant_id: "variant_abc123", quantity: 2 }] };

function request(
  body: unknown,
  headers: Record<string, string> = { "sec-fetch-site": "same-origin" },
): NextRequest {
  return new NextRequest(
    "https://market.example.com/api/installments/calculator",
    {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: typeof body === "string" ? body : JSON.stringify(body),
    },
  );
}

function withItems(row: Record<string, unknown>): unknown {
  return { items: [{ variant_id: "variant_abc123", quantity: 1, ...row }] };
}

const SERVER_ANSWER = {
  data: {
    valid_until: null,
    options: [
      {
        program: "bnpl",
        title: "Тестовая программа",
        down_payment: 0,
        installments: 3,
        interval: "month",
        regular_payment: 100000,
        markup: 0,
        total_amount: 300000,
      },
    ],
  },
};

describe("POST /api/installments/calculator", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify(SERVER_ANSWER), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("answers 403 to a request from another site", async () => {
    const response = await POST(
      request(VALID, { "sec-fetch-site": "cross-site" }),
    );

    expect(response.status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("answers 403 when the site header is missing", async () => {
    const response = await POST(request(VALID, {}));

    expect(response.status).toBe(403);
  });

  it.each([
    ["a body that is not JSON", "{not json"],
    [
      "a body larger than 20 KB",
      {
        items: [
          {
            variant_id: "variant_abc123",
            quantity: 1,
            pad: "x".repeat(21 * 1024),
          },
        ],
      },
    ],
    ["no items array", { items: "variant_abc123" }],
    ["an empty items array", { items: [] }],
    [
      "51 rows",
      {
        items: Array.from({ length: 51 }, () => ({
          variant_id: "variant_abc123",
          quantity: 1,
        })),
      },
    ],
    [
      "a variant id with the wrong prefix",
      withItems({ variant_id: "product_abc123" }),
    ],
    ["a variant id with a dash", withItems({ variant_id: "variant_abc-123" })],
    ["a variant id that is a number", withItems({ variant_id: 123 })],
    ["quantity 0", withItems({ quantity: 0 })],
    ["quantity 100", withItems({ quantity: 100 })],
    ["a fractional quantity", withItems({ quantity: 1.5 })],
    ["a quantity given as text", withItems({ quantity: "2" })],
  ])("answers 400 for %s", async (_name, body) => {
    const response = await POST(request(body));

    expect(response.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("answers 503 with no body when the calculation cannot be read", async () => {
    fetchMock.mockResolvedValue(new Response("boom", { status: 500 }));

    const response = await POST(request(VALID));

    expect(response.status).toBe(503);
    expect(await response.text()).toBe("");
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  });

  it("sends only variant_id and quantity to the marketplace", async () => {
    const response = await POST(
      request({
        items: [
          { variant_id: "variant_abc123", quantity: 2, price: 1, token: "x" },
        ],
      }),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    const [, init] = fetchMock.mock.calls[0];
    expect(JSON.parse(init.body)).toEqual({
      items: [{ variant_id: "variant_abc123", quantity: 2 }],
    });
    expect(init.headers["X-Spree-Api-Key"]).toBe("pk_test");
  });
});
