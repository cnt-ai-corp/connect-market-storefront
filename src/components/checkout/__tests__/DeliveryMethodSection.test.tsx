import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

vi.mock("@/hooks/useFormatMoney", () => ({
  useFormatMoney: () => (amount: string) => amount,
}));

import { DeliveryMethodSection } from "@/components/checkout/DeliveryMethodSection";

function renderSection(hasAddress: boolean) {
  return render(
    <DeliveryMethodSection
      fulfillments={[]}
      currency="USD"
      onDeliveryRateSelect={vi.fn().mockResolvedValue(undefined)}
      processing={false}
      hasAddress={hasAddress}
    />,
  );
}

describe("DeliveryMethodSection with no fulfillments", () => {
  it("asks for a shipping address when the cart has none", () => {
    renderSection(false);

    expect(
      screen.getByText("enterShippingAddressForMethods"),
    ).toBeInTheDocument();
    expect(screen.queryByText("noDeliveryMethods")).not.toBeInTheDocument();
  });

  it("says no methods apply when the cart has an address but no rates", () => {
    renderSection(true);

    expect(screen.getByText("noDeliveryMethods")).toBeInTheDocument();
    expect(
      screen.queryByText("enterShippingAddressForMethods"),
    ).not.toBeInTheDocument();
  });
});
