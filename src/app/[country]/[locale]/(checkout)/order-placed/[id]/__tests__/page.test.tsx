import { render, screen, waitFor } from "@testing-library/react";
import { Suspense } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
  useLocale: () => "ru",
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/ru/ru/order-placed/cart_1",
}));

vi.mock("@/contexts/CheckoutContext", () => ({
  useCheckout: () => ({ setSummaryContent: vi.fn() }),
}));

vi.mock("@/lib/analytics/gtm", () => ({
  trackPurchase: vi.fn(),
}));

vi.mock("@/lib/utils/completed-order-cache", () => ({
  getCachedCompletedOrder: () => null,
}));

const getCompletedOrder = vi.fn();
vi.mock("@/lib/data/checkout", () => ({
  getCompletedOrder: (...args: unknown[]) => getCompletedOrder(...args),
}));

const getOrderInstallment = vi.fn();
vi.mock("@/lib/data/installments", () => ({
  getOrderInstallment: (...args: unknown[]) => getOrderInstallment(...args),
}));

vi.mock("@/components/order/AddressBlock", () => ({
  AddressBlock: () => null,
}));
vi.mock("@/components/order/OrderTotals", () => ({ OrderTotals: () => null }));
vi.mock("@/components/ui/product-image", () => ({ ProductImage: () => null }));

import OrderPlacedPage from "@/app/[country]/[locale]/(checkout)/order-placed/[id]/page";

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

function order(payments: unknown[]) {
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
  };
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

// A promise already marked fulfilled, so `use(params)` reads it without suspending.
function resolvedParams() {
  const value = { id: "cart_1", country: "ru", locale: "ru" };
  return Object.assign(Promise.resolve(value), { status: "fulfilled", value });
}

function renderPage() {
  return render(
    <Suspense fallback={null}>
      <OrderPlacedPage params={resolvedParams()} />
    </Suspense>,
  );
}

async function waitForOrder() {
  await screen.findByText("thanksForOrderAnonymous");
}

describe("order-placed page with installments", () => {
  beforeEach(() => {
    getCompletedOrder.mockReset();
    getOrderInstallment.mockReset();
  });

  it("shows the installment summary when the order has one", async () => {
    getCompletedOrder.mockResolvedValue(order([INSTALLMENTS_PAYMENT]));
    getOrderInstallment.mockResolvedValue(SUMMARY);

    renderPage();

    await screen.findByText("installmentSummaryTitle");
    expect(getOrderInstallment).toHaveBeenCalledWith("order_1");
    expect(screen.getByText("Партнёр · 12 месяцев")).toBeTruthy();
    expect(screen.getByText("installmentsPlaced")).toBeTruthy();
    expect(screen.queryByText("orderNotFound")).toBeNull();
    expect(screen.queryByText("failedToLoad")).toBeNull();
  });

  it("keeps only the placed line when the order has no summary, with no error", async () => {
    getCompletedOrder.mockResolvedValue(order([INSTALLMENTS_PAYMENT]));
    getOrderInstallment.mockResolvedValue(null);

    renderPage();

    await waitForOrder();
    expect(getOrderInstallment).toHaveBeenCalledWith("order_1");
    expect(screen.getByText("installmentsPlaced")).toBeTruthy();
    expect(screen.queryByText("installmentSummaryTitle")).toBeNull();
    expect(screen.queryByText("orderNotFound")).toBeNull();
    expect(screen.queryByText("failedToLoad")).toBeNull();
  });

  it("keeps the placed line when reading the summary fails", async () => {
    getCompletedOrder.mockResolvedValue(order([INSTALLMENTS_PAYMENT]));
    getOrderInstallment.mockRejectedValue(new Error("network down"));

    renderPage();

    await waitForOrder();
    expect(screen.getByText("installmentsPlaced")).toBeTruthy();
    expect(screen.queryByText("failedToLoad")).toBeNull();
  });

  it("asks for no summary for an order paid another way", async () => {
    getCompletedOrder.mockResolvedValue(order([STRIPE_PAYMENT]));

    renderPage();

    await waitForOrder();
    await waitFor(() => expect(getCompletedOrder).toHaveBeenCalled());
    expect(getOrderInstallment).not.toHaveBeenCalled();
    expect(screen.queryByText("installmentsPlaced")).toBeNull();
  });
});
