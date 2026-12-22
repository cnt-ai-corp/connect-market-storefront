import { render, screen, waitFor } from "@testing-library/react";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/installments/programs/route";

// Regression: the marketplace's snake_case answer must reach the screen through
// one conversion. The page's route, the real server action and the real form run
// here; only the marketplace's fetch is stubbed.

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
  useLocale: () => "ru",
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({ set: vi.fn() }),
}));

vi.mock("@/lib/spree", () => ({
  getConfig: () => ({
    baseUrl: "https://api.test",
    publishableKey: "pk_test",
  }),
  getCartOptions: async () => ({ spreeToken: "tok_guest", token: undefined }),
  getLocaleOptions: async () => ({ country: "ru", locale: "ru" }),
}));

vi.mock("@/lib/data/checkout", () => ({
  resolveSurfaceForCart: async () => "dtc",
}));

vi.mock("@/lib/data/payment", () => ({
  createCheckoutPaymentSession: vi.fn(),
}));

vi.mock("@/lib/data/utils", () => ({
  actionError: async (key: string) => key,
}));

import { InstallmentsPaymentForm } from "@/components/checkout/InstallmentsPaymentForm";

const WITHOUT_MARKUP = {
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

// 5 088 000 kopecks is 50 880 ₽: 48 000 ₽ plus a 2 880 ₽ markup.
const WITH_MARKUP = {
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

// What a shopper reads on the page: spaces normalised, so 48 000 ₽ matches either space.
function pageText(): string {
  return (document.body.textContent ?? "").replace(/\s/g, " ");
}

// The shared block's format: spaces between thousands, kopecks only when they are not zero.
function money(decimal: string): string {
  const [whole, cents] = decimal.split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  const tail = cents && cents !== "00" ? `,${cents}` : "";
  return `${grouped}${tail} ₽`;
}

/**
 * The page's own call goes to the real route; any other call is the marketplace's
 * and gets the given answer.
 */
function stubFetch(
  upstream: (input: string, init: RequestInit) => Promise<Response>,
) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string, init: RequestInit) => {
      if (input.startsWith("/api/installments/programs")) {
        return GET(new NextRequest(new URL(input, "https://shop.test")));
      }
      return upstream(input, init);
    }),
  );
}

function renderForm() {
  const onStart = vi.fn().mockResolvedValue({ success: false, error: "x" });
  render(
    <InstallmentsPaymentForm
      cartId="cart_abc123"
      amount="50880.00"
      currency="RUB"
      onReady={() => {}}
      onStart={onStart as never}
    />,
  );
  return onStart;
}

describe("installment programs from the raw marketplace answer to the screen", () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  it("shows each program's title, payments, dates and price rows", async () => {
    const upstream = vi.fn(async () =>
      answer({ data: [WITHOUT_MARKUP, WITH_MARKUP] }),
    );
    stubFetch(upstream);

    renderForm();

    await screen.findByText("Без наценки");
    expect(screen.getByText("С наценкой")).toBeTruthy();

    const text = pageText();
    // 1 200 000 kopecks per payment; the no-markup programme's four payments.
    expect(text).toContain(`Первый взнос: ${money("12000.00")}`);
    expect(text).toContain(money("12000.00"));
    // The markup programme: two payments of 25 440 ₽ each.
    expect(text).toContain(money("25440.00"));
    // The dates from the answer, in Russian.
    expect(text).toContain("5 января");
    expect(text).toContain("16 февраля");
    expect(text).toContain("1 марта");
    // The markup line appears once, for the markup programme only, as one line with the total.
    expect(text.split("Наценка").length - 1).toBe(1);
    expect(text).toContain(
      `Наценка ${money("2880.00")}, итого ${money("50880.00")}`,
    );
    expect(screen.queryByText("installmentsNoPrograms")).toBeNull();

    const [url, init] = upstream.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe(
      "https://api.test/api/v3/store/connect/carts/cart_abc123/installment_programs",
    );
    expect(init.headers).toMatchObject({
      "X-Spree-Api-Key": "pk_test",
      "x-spree-token": "tok_guest",
    });
  });

  it("keeps the good program when another one is broken", async () => {
    const broken = structuredClone(WITHOUT_MARKUP);
    broken.example.schedule[0].amount = 1200000.5;
    stubFetch(vi.fn(async () => answer({ data: [broken, WITH_MARKUP] })));

    renderForm();

    await screen.findByText("С наценкой");
    expect(screen.queryByText("Без наценки")).toBeNull();
  });

  it("says the terms did not load when the marketplace fails", async () => {
    stubFetch(vi.fn(async () => answer({ error: { code: "boom" } }, 500)));

    renderForm();

    await screen.findByText("installmentsLoadFailed");
    expect(screen.queryByText("installmentsNoPrograms")).toBeNull();
    expect(pageText()).not.toContain(money("48000.00"));
  });

  it("says the terms did not load when the request times out", async () => {
    stubFetch(
      vi.fn(async () => {
        throw new DOMException("The operation timed out.", "TimeoutError");
      }),
    );

    renderForm();

    await waitFor(() =>
      expect(screen.getByText("installmentsLoadFailed")).toBeTruthy(),
    );
  });
});
