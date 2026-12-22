import type { Order } from "@spree/sdk";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
  useLocale: () => "ru",
}));

vi.mock("next-intl/server", () => ({
  getTranslations: async () =>
    Object.assign((key: string) => key, { has: () => true }),
}));

vi.mock("@/components/order/AddressBlock", () => ({
  AddressBlock: () => null,
}));
vi.mock("@/components/order/FulfillmentBlock", () => ({
  FulfillmentBlock: () => null,
}));
vi.mock("@/components/order/LineItemCard", () => ({
  LineItemCard: () => null,
}));
vi.mock("@/components/order/OrderTotals", () => ({ OrderTotals: () => null }));

const getOrderInstallment = vi.fn();
vi.mock("@/lib/data/installments", () => ({
  getOrderInstallment: (...args: unknown[]) => getOrderInstallment(...args),
}));

import { OrderDetail } from "@/components/account/OrderDetail";

const INSTALLMENTS_PAYMENT = {
  id: "pay_1",
  status: "completed",
  amount: "50880.00",
  source_type: null,
  source: null,
  payment_method: {
    id: "pm_inst",
    name: "Рассрочка",
    type: "installments",
    session_required: true,
  },
};

const STRIPE_PAYMENT = {
  ...INSTALLMENTS_PAYMENT,
  payment_method: {
    id: "pm_card",
    name: "Карта",
    type: "stripe",
    session_required: true,
  },
};

function order(payments: unknown[]): Order {
  return {
    id: "order_1",
    number: "R100",
    completed_at: "2027-01-05T10:00:00Z",
    email: "buyer@example.com",
    currency: "RUB",
    customer_note: null,
    po_number: null,
    billing_address: null,
    shipping_address: null,
    payments,
    fulfillments: [],
    items: [],
    total: "50880.00",
    payment_status: "paid",
    fulfillment_status: "unfulfilled",
  } as unknown as Order;
}

const SUMMARY = {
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
};

async function renderDetail(orderValue: Order) {
  const element = await OrderDetail({
    order: orderValue,
    basePath: "/ru/ru",
    locale: "ru",
  });
  render(element);
}

describe("OrderDetail with installments", () => {
  beforeEach(() => {
    getOrderInstallment.mockReset();
  });

  it("shows the installment summary of an installment order", async () => {
    getOrderInstallment.mockResolvedValue(SUMMARY);

    await renderDetail(order([INSTALLMENTS_PAYMENT]));

    expect(getOrderInstallment).toHaveBeenCalledWith("order_1");
    expect(screen.getByText("installmentSummaryTitle")).toBeTruthy();
    expect(screen.getByText("Партнёр · 12 месяцев")).toBeTruthy();
    expect(screen.getByText("installmentsPlaced")).toBeTruthy();
  });

  it("keeps only the placed line when there is no summary", async () => {
    getOrderInstallment.mockResolvedValue(null);

    await renderDetail(order([INSTALLMENTS_PAYMENT]));

    expect(getOrderInstallment).toHaveBeenCalledWith("order_1");
    expect(screen.getByText("installmentsPlaced")).toBeTruthy();
    expect(screen.queryByText("installmentSummaryTitle")).toBeNull();
  });

  it("asks for no summary for an order paid another way", async () => {
    await renderDetail(order([STRIPE_PAYMENT]));

    expect(getOrderInstallment).not.toHaveBeenCalled();
    expect(screen.queryByText("installmentsPlaced")).toBeNull();
    expect(screen.queryByText("installmentSummaryTitle")).toBeNull();
  });
});
