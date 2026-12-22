import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { InstallmentCalculator } from "../InstallmentCalculator";

const locale = vi.hoisted(() => ({ value: "ru" }));

vi.mock("next-intl", () => ({
  useLocale: () => locale.value,
}));

// The page formats money with the real formatter; here the amount is shown as the decimal string it was given.
vi.mock("@/hooks/useFormatMoney", () => ({
  useFormatMoney:
    () =>
    (amount: string | null | undefined, currency: string | null | undefined) =>
      amount && currency ? `${amount} ${currency}` : "",
}));

const ITEMS = [{ variant_id: "variant_abc123", quantity: 1 }];

function option(overrides: Record<string, unknown> = {}) {
  return {
    program: "bnpl",
    title: "Тестовая программа",
    downPayment: 0,
    installments: 3,
    interval: null,
    regularPayment: 50000,
    markup: 0,
    totalAmount: 150000,
    ...overrides,
  };
}

function answer(options: unknown[]) {
  return {
    ok: true,
    json: async () => ({ validUntil: null, options }),
  } as unknown as Response;
}

const DISCLAIMER = "Точные условия увидите до подписания";

async function renderWith(options: unknown[], currency = "RUB") {
  const fetchMock = vi.fn().mockResolvedValue(answer(options));
  vi.stubGlobal("fetch", fetchMock);
  const view = render(
    <InstallmentCalculator items={ITEMS} currency={currency} />,
  );
  await screen.findByText(DISCLAIMER);
  return { ...view, fetchMock };
}

describe("InstallmentCalculator text", () => {
  beforeEach(() => {
    locale.value = "ru";
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("names the first payment, then the regular payments", async () => {
    await renderWith([
      option({
        downPayment: 100000,
        installments: 3,
        regularPayment: 50000,
        interval: "month",
      }),
    ]);

    expect(
      screen.getByText(
        "В рассрочку: первый взнос 1000.00 RUB, затем 3 платежа по 500.00 RUB каждый месяц",
      ),
    ).toBeInTheDocument();
  });

  it("omits the first payment when it is zero", async () => {
    await renderWith([
      option({
        downPayment: 0,
        installments: 1,
        regularPayment: 200000,
        interval: null,
      }),
    ]);

    expect(
      screen.getByText("В рассрочку: 1 платёж по 2000.00 RUB"),
    ).toBeInTheDocument();
  });

  it.each([
    [1, "платёж"],
    [3, "платежа"],
    [5, "платежей"],
  ])("uses the right word for %i payments", async (count, word) => {
    await renderWith([
      option({ installments: count, regularPayment: 100, interval: null }),
    ]);

    expect(
      screen.getByText(`В рассрочку: ${count} ${word} по 1.00 RUB`),
    ).toBeInTheDocument();
  });

  it("shows the full sum only when there is a markup", async () => {
    await renderWith([option({ markup: 33005, totalAmount: 330050 })]);

    expect(screen.getByText("Полная сумма: 3300.50 RUB")).toBeInTheDocument();
  });

  it("shows no full sum when the markup is zero", async () => {
    await renderWith([option({ markup: 0 })]);

    expect(screen.queryByText(/Полная сумма/)).not.toBeInTheDocument();
  });

  it("shows kopecks", async () => {
    await renderWith([
      option({ regularPayment: 12345, installments: 2, interval: null }),
    ]);

    expect(
      screen.getByText("В рассрочку: 2 платежа по 123.45 RUB"),
    ).toBeInTheDocument();
  });

  it.each([
    ["week", "каждую неделю"],
    ["two_weeks", "каждые 2 недели"],
    ["month", "каждый месяц"],
  ])("adds the %s interval after the amount", async (interval, text) => {
    await renderWith([
      option({ installments: 2, regularPayment: 100, interval }),
    ]);

    expect(
      screen.getByText(`В рассрочку: 2 платежа по 1.00 RUB ${text}`),
    ).toBeInTheDocument();
  });

  it("shows the disclaimer once under all options", async () => {
    await renderWith([option({ program: "a" }), option({ program: "b" })]);

    expect(screen.getAllByText(DISCLAIMER)).toHaveLength(1);
  });
});

describe("InstallmentCalculator without a calculation", () => {
  beforeEach(() => {
    locale.value = "ru";
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("renders nothing for an empty list", async () => {
    const fetchMock = vi.fn().mockResolvedValue(answer([]));
    vi.stubGlobal("fetch", fetchMock);
    const { container } = render(
      <InstallmentCalculator items={ITEMS} currency="RUB" />,
    );

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(container).toBeEmptyDOMElement();
  });

  it("renders nothing and shows no error when the request fails", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue({ ok: false, status: 500 } as Response);
    vi.stubGlobal("fetch", fetchMock);
    const { container } = render(
      <InstallmentCalculator items={ITEMS} currency="RUB" />,
    );

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(container).toBeEmptyDOMElement();
  });

  it("asks nothing on the English page", async () => {
    locale.value = "en";
    const fetchMock = vi.fn().mockResolvedValue(answer([option()]));
    vi.stubGlobal("fetch", fetchMock);
    const { container } = render(
      <InstallmentCalculator items={ITEMS} currency="RUB" />,
    );

    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(container).toBeEmptyDOMElement();
  });

  it("asks nothing in a currency other than RUB", async () => {
    const fetchMock = vi.fn().mockResolvedValue(answer([option()]));
    vi.stubGlobal("fetch", fetchMock);
    const { container } = render(
      <InstallmentCalculator items={ITEMS} currency="USD" />,
    );

    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(container).toBeEmptyDOMElement();
  });
});
