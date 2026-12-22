import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { InstallmentOptionProps } from "@/components/installments/InstallmentOption";

let currentLocale = "ru";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) =>
    key === "installmentExampleNote"
      ? "Пример, срок вы выберете на следующем шаге"
      : key,
  useLocale: () => currentLocale,
}));

vi.mock("@/hooks/useFormatMoney", () => ({
  useFormatMoney: () => (amount: string, currency: string) =>
    `${amount} ${currency}`,
}));

import { InstallmentOption } from "@/components/installments/InstallmentOption";

const props: InstallmentOptionProps = {
  program: "bnpl",
  title: "Рассрочка без переплаты",
  subtitle: "Четыре платежа",
  example: {
    planTitle: "План",
    downPayment: 0,
    markup: 288000,
    totalAmount: 5088000,
    schedule: [
      { n: 1, dueDate: "2027-01-05", amount: 1272000 },
      { n: 2, dueDate: "2027-02-05", amount: 1272000 },
    ],
  },
  name: "payment",
  value: "bnpl",
  checked: true,
  currency: "RUB",
  onSelect: vi.fn(),
};

describe("InstallmentOption", () => {
  beforeEach(() => {
    currentLocale = "ru";
  });

  describe("ru and RUB", () => {
    it("renders the shared block with a checked radio", () => {
      const { container } = render(<InstallmentOption {...props} />);

      expect(container.querySelector(".cnt-inst-option")).not.toBeNull();
      expect(screen.getByRole("radio")).toBeChecked();
    });

    it("calls onSelect with the value when the card is picked", () => {
      const onSelect = vi.fn();
      render(
        <InstallmentOption {...props} checked={false} onSelect={onSelect} />,
      );

      fireEvent.click(screen.getByRole("radio"));

      expect(onSelect).toHaveBeenCalledWith("bnpl");
    });

    it("shows the example note under the block", () => {
      const { container } = render(<InstallmentOption {...props} />);

      const note = screen.getByText(
        "Пример, срок вы выберете на следующем шаге",
      );
      expect(note.tagName).toBe("P");
      expect(
        container.querySelector(".cnt-inst-option")?.nextElementSibling,
      ).toBe(note);
    });

    it("accepts the murabaha program", () => {
      const { container } = render(
        <InstallmentOption {...props} program="murabaha" value="murabaha" />,
      );

      expect(container.querySelector(".cnt-inst-option")).not.toBeNull();
    });
  });

  describe("other locale, currency or program", () => {
    it("keeps the old markup for en and USD", () => {
      currentLocale = "en";
      const { container } = render(
        <InstallmentOption {...props} currency="USD" />,
      );

      expect(container.querySelector(".cnt-inst-option")).toBeNull();
      expect(screen.getByRole("radio")).toBeChecked();
    });

    it("keeps the old markup for ru with USD", () => {
      const { container } = render(
        <InstallmentOption {...props} currency="USD" />,
      );

      expect(container.querySelector(".cnt-inst-option")).toBeNull();
    });

    it("keeps the old markup for an unknown program", () => {
      const { container } = render(
        <InstallmentOption {...props} program="other" value="other" />,
      );

      expect(container.querySelector(".cnt-inst-option")).toBeNull();
    });
  });
});
