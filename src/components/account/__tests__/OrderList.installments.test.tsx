import type { Order } from "@spree/sdk";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next-intl/server", () => ({
  getTranslations: async () =>
    Object.assign((key: string) => key, { has: () => true }),
}));

import { OrderList } from "@/components/account/OrderList";

const INSTALLMENTS = {
  payment_status: "paid",
  payments: [
    {
      status: "completed",
      payment_method: { type: "installments", session_required: true },
    },
  ],
};

function order(overrides: Record<string, unknown>): Order {
  return {
    id: "order_1",
    number: "R100",
    completed_at: "2027-01-05T10:00:00Z",
    payment_status: "paid",
    fulfillment_status: "unfulfilled",
    currency: "RUB",
    total: "50880.00",
    payments: [],
    ...overrides,
  } as unknown as Order;
}

async function renderList(orders: Order[]) {
  const element = await OrderList({
    orders,
    basePath: "/ru/ru",
    locale: "ru",
  });
  render(element);
}

describe("OrderList payment status", () => {
  it("shows an installment order as in installments, not as paid", async () => {
    await renderList([order({ ...INSTALLMENTS })]);

    expect(screen.getByText("installmentsPaymentStatus")).toBeTruthy();
  });

  it("keeps the paid label for an order paid another way", async () => {
    await renderList([
      order({
        payments: [
          {
            status: "completed",
            payment_method: { type: "stripe", session_required: true },
          },
        ],
      }),
    ]);

    expect(screen.queryByText("installmentsPaymentStatus")).toBeNull();
  });

  it("keeps the status of an installment order that is no longer paid", async () => {
    await renderList([order({ ...INSTALLMENTS, payment_status: "refunded" })]);

    expect(screen.queryByText("installmentsPaymentStatus")).toBeNull();
  });
});
