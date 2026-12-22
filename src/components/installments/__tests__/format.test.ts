import { describe, expect, it } from "vitest";
import {
  formatDueDate,
  kopecksToDecimal,
} from "@/components/installments/format";
import { hasInstallmentPayment } from "@/components/installments/payments";

describe("kopecksToDecimal", () => {
  it.each([
    [0, "0.00"],
    [5, "0.05"],
    [50, "0.50"],
    [100, "1.00"],
    [4800050, "48000.50"],
    [5088000, "50880.00"],
  ])("turns %i kopecks into %s", (minor, decimal) => {
    expect(kopecksToDecimal(minor)).toBe(decimal);
  });
});

describe("formatDueDate", () => {
  it("shows the day and the month in the page language, without a time zone shift", () => {
    expect(formatDueDate("2027-01-05", "ru")).toBe("5 января");
    expect(formatDueDate("2027-01-05", "en")).toBe("January 5");
  });

  it("shows a date that cannot be read as it came", () => {
    expect(formatDueDate("2027-13-45", "ru")).toBe("2027-13-45");
  });
});

describe("hasInstallmentPayment", () => {
  const installments = {
    type: "installments",
    session_required: true,
  };

  it("is true for a payment made through installments", () => {
    expect(
      hasInstallmentPayment([
        { status: "completed", payment_method: installments },
      ]),
    ).toBe(true);
  });

  it("ignores void and invalid installment payments", () => {
    expect(
      hasInstallmentPayment([
        { status: "void", payment_method: installments },
        { status: "invalid", payment_method: installments },
      ]),
    ).toBe(false);
  });

  it("is false for the other payment methods", () => {
    expect(
      hasInstallmentPayment([
        {
          status: "completed",
          payment_method: { type: "stripe", session_required: true },
        },
        {
          status: "completed",
          payment_method: { type: "check", session_required: false },
        },
        { status: "completed", payment_method: null },
      ]),
    ).toBe(false);
  });
});
