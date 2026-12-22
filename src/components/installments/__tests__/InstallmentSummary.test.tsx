import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { InstallmentOrderSummary } from "@/lib/connect-market/installment-programs";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
  useLocale: () => "ru",
}));

vi.mock("@/hooks/useFormatMoney", () => ({
  useFormatMoney: () => (value: string) => value,
}));

import { InstallmentSummary } from "@/components/installments/InstallmentSummary";

const SUMMARY: InstallmentOrderSummary = {
  partnerTitle: "Партнёр",
  program: "bnpl",
  planTitle: "4 платежа",
  downPayment: 1200000,
  markup: 0,
  regularPayment: 1200000,
  lastDueDate: "2027-02-16",
  totalAmount: 4800000,
  schedule: [
    { n: 1, dueDate: "2027-01-05", amount: 1200000 },
    { n: 2, dueDate: "2027-01-19", amount: 1200000 },
    { n: 3, dueDate: "2027-02-02", amount: 1200000 },
    { n: 4, dueDate: "2027-02-16", amount: 1200000 },
  ],
};

describe("InstallmentSummary layout", () => {
  it("lays the payments out in columns that wrap by width, not by breakpoint", () => {
    const { container } = render(
      <InstallmentSummary summary={SUMMARY} currency="RUB" />,
    );
    const grid = container.querySelector(".gap-x-3");

    expect(grid?.className).toContain(
      "grid-cols-[repeat(auto-fit,minmax(6.5rem,1fr))]",
    );
    expect(grid?.className).not.toContain("sm:grid-cols-4");
    expect(grid?.className).not.toContain("grid-cols-2 ");
  });

  it("keeps each payment amount on one line", () => {
    const { container } = render(
      <InstallmentSummary summary={SUMMARY} currency="RUB" />,
    );
    const amounts = container.querySelectorAll(
      ".gap-x-3 > span > span:first-child",
    );

    expect(amounts.length).toBe(4);
    for (const node of amounts) {
      expect(node.className).toContain("whitespace-nowrap");
    }
  });
});
