import { afterEach, describe, expect, it, vi } from "vitest";
import {
  fetchInstallmentPrograms,
  fetchOrderInstallment,
} from "@/lib/connect-market/installment-programs";

const REQUEST = {
  baseUrl: "https://api.test",
  publishableKey: "pk_test",
  spreeToken: "tok_guest",
};

// The raw marketplace answer. 5 088 000 kopecks is 50 880 ₽: 48 000 ₽ plus a 2 880 ₽ markup.
const withoutMarkup = {
  program: "bnpl",
  title: "Без наценки",
  subtitle: "4 платежа",
  example: {
    plan_title: "4 платежа",
    down_payment: 1200000,
    markup: 0,
    total_amount: 4800000,
    schedule: [
      { n: 1, due_date: "2027-01-05", amount: 1200000 },
      { n: 2, due_date: "2027-01-19", amount: 1200000 },
      { n: 3, due_date: "2027-02-02", amount: 1200000 },
      { n: 4, due_date: "2027-02-16", amount: 1200000 },
    ],
  },
};

const withMarkup = {
  program: "murabaha",
  title: "С наценкой",
  subtitle: "12 месяцев",
  example: {
    plan_title: "12 месяцев",
    down_payment: 0,
    markup: 288000,
    total_amount: 5088000,
    schedule: [
      { n: 1, due_date: "2027-02-01", amount: 2544000 },
      { n: 2, due_date: "2027-03-01", amount: 2544000 },
    ],
  },
};

function answer(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function stubFetch(response: () => Promise<Response>) {
  const fetchMock = vi.fn(response);
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("fetchInstallmentPrograms", () => {
  it("turns the raw answer into camelCase programs with whole kopecks", async () => {
    stubFetch(async () => answer({ data: [withoutMarkup, withMarkup] }));

    const programs = await fetchInstallmentPrograms("cart_abc123", REQUEST);

    expect(programs).toEqual([
      {
        program: "bnpl",
        title: "Без наценки",
        subtitle: "4 платежа",
        example: {
          planTitle: "4 платежа",
          downPayment: 1200000,
          markup: 0,
          totalAmount: 4800000,
          schedule: [
            { n: 1, dueDate: "2027-01-05", amount: 1200000 },
            { n: 2, dueDate: "2027-01-19", amount: 1200000 },
            { n: 3, dueDate: "2027-02-02", amount: 1200000 },
            { n: 4, dueDate: "2027-02-16", amount: 1200000 },
          ],
        },
      },
      {
        program: "murabaha",
        title: "С наценкой",
        subtitle: "12 месяцев",
        example: {
          planTitle: "12 месяцев",
          downPayment: 0,
          markup: 288000,
          totalAmount: 5088000,
          schedule: [
            { n: 1, dueDate: "2027-02-01", amount: 2544000 },
            { n: 2, dueDate: "2027-03-01", amount: 2544000 },
          ],
        },
      },
    ]);
  });

  it("drops only the broken program", async () => {
    const floatAmount = structuredClone(withoutMarkup);
    floatAmount.example.schedule[0].amount = 1200000.5;
    const negativeMarkup = structuredClone(withMarkup);
    negativeMarkup.example.markup = -1;
    const markupAboveTotal = structuredClone(withMarkup);
    markupAboveTotal.example.markup = 9999999999;
    const badCode = { ...withoutMarkup, program: "Bnpl-2" };
    const noSchedule = structuredClone(withMarkup);
    noSchedule.example.schedule = [];
    const badDate = structuredClone(withoutMarkup);
    badDate.example.schedule[0].due_date = "5 января";

    stubFetch(async () =>
      answer({
        data: [
          floatAmount,
          negativeMarkup,
          markupAboveTotal,
          badCode,
          noSchedule,
          badDate,
          withMarkup,
        ],
      }),
    );

    const programs = await fetchInstallmentPrograms("cart_abc123", REQUEST);

    expect(programs?.map((item) => item.program)).toEqual(["murabaha"]);
  });

  it("returns an empty list when there are no programs", async () => {
    stubFetch(async () => answer({ data: [] }));
    expect(await fetchInstallmentPrograms("cart_abc123", REQUEST)).toEqual([]);
  });

  it("returns null for an answer without a data list", async () => {
    stubFetch(async () => answer({ programs: [withMarkup] }));
    expect(await fetchInstallmentPrograms("cart_abc123", REQUEST)).toBeNull();
  });

  it("returns null for an error status", async () => {
    stubFetch(async () => answer({ error: { code: "boom" } }, 500));
    expect(await fetchInstallmentPrograms("cart_abc123", REQUEST)).toBeNull();
  });

  it("returns null for a body that is not JSON", async () => {
    stubFetch(async () => new Response("<html>", { status: 200 }));
    expect(await fetchInstallmentPrograms("cart_abc123", REQUEST)).toBeNull();
  });

  it("returns null when the request times out", async () => {
    stubFetch(async () => {
      throw new DOMException("The operation timed out.", "TimeoutError");
    });
    expect(await fetchInstallmentPrograms("cart_abc123", REQUEST)).toBeNull();
  });

  it("returns null when the request fails at the network", async () => {
    stubFetch(async () => {
      throw new TypeError("fetch failed");
    });
    expect(await fetchInstallmentPrograms("cart_abc123", REQUEST)).toBeNull();
  });

  it("sends the store key and the cart token, and never caches", async () => {
    const fetchMock = stubFetch(async () => answer({ data: [] }));

    await fetchInstallmentPrograms("cart_abc123", {
      ...REQUEST,
      token: "access_jwt",
    });

    const [url, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe(
      "https://api.test/api/v3/store/connect/carts/cart_abc123/installment_programs",
    );
    expect(init.cache).toBe("no-store");
    expect(init.headers).toEqual({
      Accept: "application/json",
      "X-Spree-Api-Key": "pk_test",
      "x-spree-token": "tok_guest",
      Authorization: "Bearer access_jwt",
    });
  });
});

describe("fetchOrderInstallment", () => {
  it("returns the summary in camelCase", async () => {
    stubFetch(async () =>
      answer({
        data: {
          program: "murabaha",
          summary: {
            partner_title: "Партнёр",
            program: "murabaha",
            plan_title: "12 месяцев",
            down_payment: 0,
            markup: 288000,
            regular_payment: 2544000,
            last_due_date: "2027-03-01",
            total_amount: 5088000,
            schedule: [
              { n: 1, due_date: "2027-02-01", amount: 2544000 },
              { n: 2, due_date: "2027-03-01", amount: 2544000 },
            ],
          },
        },
      }),
    );

    const summary = await fetchOrderInstallment("order_1", REQUEST);

    expect(summary).toEqual({
      partnerTitle: "Партнёр",
      program: "murabaha",
      planTitle: "12 месяцев",
      downPayment: 0,
      markup: 288000,
      regularPayment: 2544000,
      lastDueDate: "2027-03-01",
      totalAmount: 5088000,
      schedule: [
        { n: 1, dueDate: "2027-02-01", amount: 2544000 },
        { n: 2, dueDate: "2027-03-01", amount: 2544000 },
      ],
    });
  });

  it("returns null when there is no summary", async () => {
    stubFetch(async () => answer({ data: null }));
    expect(await fetchOrderInstallment("order_1", REQUEST)).toBeNull();
  });

  it("returns null for a summary that is null", async () => {
    stubFetch(async () =>
      answer({ data: { program: "murabaha", summary: null } }),
    );
    expect(await fetchOrderInstallment("order_1", REQUEST)).toBeNull();
  });

  it("returns null for a summary with a missing field", async () => {
    stubFetch(async () =>
      answer({
        data: { program: "murabaha", summary: { partner_title: "x" } },
      }),
    );
    expect(await fetchOrderInstallment("order_1", REQUEST)).toBeNull();
  });

  it("returns null when the request fails", async () => {
    stubFetch(async () => {
      throw new TypeError("network down");
    });
    expect(await fetchOrderInstallment("order_1", REQUEST)).toBeNull();
  });
});

describe("request timeout", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  // A fetch that never answers and ends only when its signal aborts. The timeout
  // signal is replaced by one the test aborts, so no real seconds pass.
  function hangUntilAborted() {
    const timer = new AbortController();
    const spy = vi.spyOn(AbortSignal, "timeout").mockReturnValue(timer.signal);
    const fetchMock = vi.fn(
      (_url: string, init: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init.signal?.addEventListener("abort", () =>
            reject(new DOMException("aborted", "TimeoutError")),
          );
        }),
    );
    vi.stubGlobal("fetch", fetchMock);
    return { timer, spy };
  }

  it("gives null for the program list when the marketplace never answers", async () => {
    const { timer, spy } = hangUntilAborted();

    const pending = fetchInstallmentPrograms("cart_abc123", REQUEST);
    timer.abort();

    expect(await pending).toBeNull();
    expect(spy).toHaveBeenCalledWith(4000);
  });

  it("gives null for the order summary when the marketplace never answers", async () => {
    const { timer, spy } = hangUntilAborted();

    const pending = fetchOrderInstallment("order_1", REQUEST);
    timer.abort();

    expect(await pending).toBeNull();
    expect(spy).toHaveBeenCalledWith(4000);
  });
});
