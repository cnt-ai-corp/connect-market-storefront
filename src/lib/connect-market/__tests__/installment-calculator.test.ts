import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchInstallmentCalculator } from "../installment-calculator";

const REQUEST = {
  baseUrl: "https://market.example.com",
  publishableKey: "pk_test",
};
const ITEMS = [{ variant_id: "variant_abc123", quantity: 2 }];

const OPTION = {
  program: "bnpl",
  title: "Тестовая программа",
  down_payment: 100000,
  installments: 3,
  interval: "month",
  regular_payment: 50000,
  markup: 0,
  total_amount: 250000,
};

function answer(data: Record<string, unknown>, init?: ResponseInit): Response {
  return new Response(JSON.stringify({ data }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
    ...init,
  });
}

describe("fetchInstallmentCalculator", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns the checked answer in camelCase", async () => {
    fetchMock.mockResolvedValue(
      answer({
        valid_until: "2999-01-10T10:05:00Z",
        options: [OPTION],
      }),
    );

    const result = await fetchInstallmentCalculator(ITEMS, REQUEST);

    expect(result).toEqual({
      validUntil: "2999-01-10T10:05:00Z",
      options: [
        {
          program: "bnpl",
          title: "Тестовая программа",
          downPayment: 100000,
          installments: 3,
          interval: "month",
          regularPayment: 50000,
          markup: 0,
          totalAmount: 250000,
        },
      ],
    });
  });

  it("drops a fractional amount from its own option only", async () => {
    fetchMock.mockResolvedValue(
      answer({
        valid_until: null,
        options: [
          { ...OPTION, program: "broken", regular_payment: 500.5 },
          { ...OPTION, program: "good" },
        ],
      }),
    );

    const result = await fetchInstallmentCalculator(ITEMS, REQUEST);

    expect(result?.options.map((item) => item.program)).toEqual(["good"]);
  });

  it("keeps the first of two options with the same program", async () => {
    fetchMock.mockResolvedValue(
      answer({
        valid_until: null,
        options: [
          { ...OPTION, title: "Первая" },
          { ...OPTION, title: "Вторая" },
        ],
      }),
    );

    const result = await fetchInstallmentCalculator(ITEMS, REQUEST);

    expect(result?.options).toHaveLength(1);
    expect(result?.options[0].title).toBe("Первая");
  });

  it("returns null when the options are missing", async () => {
    fetchMock.mockResolvedValue(answer({ valid_until: null }));

    expect(await fetchInstallmentCalculator(ITEMS, REQUEST)).toBeNull();
  });

  it("returns null on a 500 answer", async () => {
    fetchMock.mockResolvedValue(
      new Response("boom", {
        status: 500,
        headers: { "Content-Type": "text/plain" },
      }),
    );

    expect(await fetchInstallmentCalculator(ITEMS, REQUEST)).toBeNull();
  });

  it("returns null when validUntil has passed", async () => {
    fetchMock.mockResolvedValue(
      answer({ valid_until: "2001-01-10T10:05:00Z", options: [OPTION] }),
    );

    expect(await fetchInstallmentCalculator(ITEMS, REQUEST)).toBeNull();
  });

  it("sends only variant_id and quantity, with the publishable key and no-store", async () => {
    fetchMock.mockResolvedValue(answer({ valid_until: null, options: [] }));

    await fetchInstallmentCalculator(
      [{ variant_id: "variant_abc123", quantity: 2, price: 999 } as never],
      REQUEST,
    );

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(
      "https://market.example.com/api/v3/store/connect/installments/calculator",
    );
    expect(init.method).toBe("POST");
    expect(init.cache).toBe("no-store");
    expect(init.headers["X-Spree-Api-Key"]).toBe("pk_test");
    expect(JSON.parse(init.body)).toEqual({ items: ITEMS });
  });
});
