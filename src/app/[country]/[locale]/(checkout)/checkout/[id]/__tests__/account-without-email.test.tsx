import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  submit: vi.fn(),
  updateOrderAddresses: vi.fn(),
  getCheckoutOrder: vi.fn(),
  account: { user: null as null | { email: string } },
  // What the buyer has typed in the email field, and the props the address
  // section was last rendered with.
  typedEmail: "",
  address: null as null | {
    onEmailBlur: (email: string) => Promise<void>;
    onAutoSave: (data: {
      email: string;
      shipping_address?: unknown;
      shipping_address_id?: string;
    }) => Promise<void>;
  },
}));

vi.mock("next-intl", () => ({
  useLocale: () => "en",
  useTranslations: () => (key: string) => key,
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => "/us/en/checkout/cart_1",
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("next/dynamic", () => ({
  default: () => () => null,
}));

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user: mocks.account.user, loading: false }),
}));

vi.mock("@/contexts/CartContext", () => ({
  useCart: () => ({ cart: null }),
}));

vi.mock("@/contexts/CheckoutContext", () => ({
  useCheckout: () => ({ setSummaryContent: vi.fn() }),
}));

vi.mock("@/components/checkout/AddressSection", async () => {
  const React = await import("react");
  return {
    AddressSection: React.forwardRef(function AddressSectionMock(
      props: NonNullable<typeof mocks.address>,
      ref,
    ) {
      React.useImperativeHandle(ref, () => ({
        getEmail: () => mocks.typedEmail.trim(),
      }));
      mocks.address = props;
      return null;
    }),
  };
});

vi.mock("@/components/checkout/DeliveryMethodSection", () => ({
  DeliveryMethodSection: () => null,
}));

vi.mock("@/components/checkout/PaymentSection", async () => {
  const React = await import("react");
  return {
    PaymentSection: React.forwardRef(function PaymentSectionMock(_props, ref) {
      React.useImperativeHandle(ref, () => ({ submit: mocks.submit }));
      return null;
    }),
  };
});

vi.mock("@/components/checkout/PurchaseOrderSection", async () => {
  const React = await import("react");
  return {
    PurchaseOrderSection: React.forwardRef(function PurchaseOrderSectionMock() {
      return null;
    }),
  };
});

vi.mock("@/components/policy/PolicyConsent", () => ({
  PolicyConsent: () => null,
}));

vi.mock("../CheckoutSidebar", () => ({
  CheckoutSidebar: () => null,
}));

vi.mock("@/lib/analytics/gtm", () => ({
  trackAddPaymentInfo: vi.fn(),
  trackAddShippingInfo: vi.fn(),
  trackBeginCheckout: vi.fn(),
}));

vi.mock("@/lib/data/addresses", () => ({
  updateAddress: vi.fn(),
}));

vi.mock("@/lib/data/checkout", () => ({
  applyCode: vi.fn(),
  getCheckoutOrder: (...args: unknown[]) => mocks.getCheckoutOrder(...args),
  removeDiscountCode: vi.fn(),
  removeGiftCard: vi.fn(),
  selectDeliveryRate: vi.fn(),
  updateCartPoNumber: vi.fn(),
  updateOrderAddresses: (...args: unknown[]) =>
    mocks.updateOrderAddresses(...args),
}));

vi.mock("@/lib/data/companies", () => ({
  adoptSoleStandingCompany: vi.fn(),
  getCartAddresses: vi.fn().mockResolvedValue([]),
}));

vi.mock("@/lib/data/cookies", () => ({
  isAuthenticated: vi.fn().mockResolvedValue(true),
}));

vi.mock("@/lib/data/countries", () => ({
  getCountry: vi.fn(),
}));

vi.mock("@/lib/data/markets", () => ({
  getMarketCountries: vi.fn(),
  resolveMarket: vi.fn(),
}));

vi.mock("@/lib/data/payment", () => ({
  completeCheckoutOrder: vi.fn(),
  completeCheckoutPaymentSession: vi.fn(),
}));

import type { Cart } from "@spree/sdk";
import { CheckoutPageContent } from "../CheckoutPageContent";

const PLACEHOLDER = "1234567@cnt.me";
const REAL = "buyer@shop.test";

function cartWith(email: string | null): Cart {
  return {
    id: "cart_1",
    email,
    items: [{ id: "li_1", quantity: 1 }],
    shipping_address: null,
    requirements: [],
    current_step: "payment",
  } as unknown as Cart;
}

function renderCheckout(cart: Cart, accountEmail: string) {
  mocks.account.user = { email: accountEmail };
  mocks.getCheckoutOrder.mockResolvedValue(cart);
  mocks.typedEmail = "";
  return render(
    <CheckoutPageContent
      cartId="cart_1"
      urlCountry="us"
      initialData={{
        cart,
        countries: [],
        isAuthenticated: true,
        selectableAddresses: [],
      }}
    />,
  );
}

async function clickPay() {
  fireEvent.click(screen.getByRole("button", { name: "payNow" }));
  await waitFor(() => expect(mocks.submit).toHaveBeenCalledTimes(1));
}

describe("checkout payment email for a buyer without an email", () => {
  beforeEach(() => {
    mocks.submit.mockReset().mockResolvedValue(undefined);
    mocks.updateOrderAddresses.mockReset().mockResolvedValue({ success: true });
    mocks.getCheckoutOrder.mockReset();
    mocks.typedEmail = "";
    mocks.address = null;
  });

  it("keeps the email the buyer typed when the account email is a placeholder", async () => {
    renderCheckout(cartWith(REAL), PLACEHOLDER);

    await clickPay();

    expect(mocks.updateOrderAddresses).not.toHaveBeenCalled();
  });

  it("writes the placeholder account email when the cart has no email", async () => {
    renderCheckout(cartWith(null), PLACEHOLDER);

    await clickPay();

    expect(mocks.updateOrderAddresses).toHaveBeenCalledWith("cart_1", {
      email: PLACEHOLDER,
    });
  });

  it("writes a real account email over a different cart email", async () => {
    renderCheckout(cartWith("old@shop.test"), REAL);

    await clickPay();

    expect(mocks.updateOrderAddresses).toHaveBeenCalledWith("cart_1", {
      email: REAL,
    });
  });

  it("keeps a typed email when the blur save is still pending at Pay", async () => {
    renderCheckout(cartWith(null), PLACEHOLDER);
    let finishSave!: (value: unknown) => void;
    mocks.updateOrderAddresses.mockImplementationOnce(
      () => new Promise((resolve) => (finishSave = resolve)),
    );
    mocks.typedEmail = REAL;

    const blur = mocks.address?.onEmailBlur(REAL);
    fireEvent.click(screen.getByRole("button", { name: "payNow" }));
    await act(async () => {
      finishSave({ success: true, cart: cartWith(REAL) });
      await blur;
    });

    await waitFor(() => expect(mocks.submit).toHaveBeenCalledTimes(1));
    expect(
      mocks.updateOrderAddresses.mock.calls.map(([, d]) => d.email),
    ).toEqual([REAL]);
  });

  it("keeps a typed email when the address save is still pending at Pay", async () => {
    renderCheckout(cartWith(null), PLACEHOLDER);
    let finishSave!: (value: unknown) => void;
    mocks.updateOrderAddresses.mockImplementationOnce(
      () => new Promise((resolve) => (finishSave = resolve)),
    );
    mocks.typedEmail = REAL;

    const save = mocks.address?.onAutoSave({
      email: REAL,
      shipping_address: { last_name: "Lovelace" },
    });
    fireEvent.click(screen.getByRole("button", { name: "payNow" }));
    await act(async () => {
      finishSave({ success: true, cart: cartWith(REAL) });
      await save;
    });

    await waitFor(() => expect(mocks.submit).toHaveBeenCalledTimes(1));
    expect(
      mocks.updateOrderAddresses.mock.calls.map(([, d]) => d.email),
    ).toEqual([REAL]);
  });

  it("writes the typed email again when the earlier save failed", async () => {
    renderCheckout(cartWith(PLACEHOLDER), PLACEHOLDER);
    mocks.updateOrderAddresses.mockResolvedValueOnce({
      success: false,
      error: "save failed",
    });
    mocks.typedEmail = REAL;

    await act(async () => {
      await mocks.address?.onEmailBlur(REAL);
    });
    await clickPay();

    // The blur's write failed, so Pay writes the same address again.
    expect(
      mocks.updateOrderAddresses.mock.calls.map(([, d]) => d.email),
    ).toEqual([REAL, REAL]);
  });

  it("stops at Pay when writing the typed email fails", async () => {
    renderCheckout(cartWith(PLACEHOLDER), PLACEHOLDER);
    mocks.updateOrderAddresses.mockResolvedValue({
      success: false,
      error: "save failed",
    });
    mocks.typedEmail = REAL;

    fireEvent.click(screen.getByRole("button", { name: "payNow" }));

    await waitFor(() =>
      expect(screen.getByText("save failed")).toBeInTheDocument(),
    );
    expect(mocks.submit).not.toHaveBeenCalled();
    expect(mocks.updateOrderAddresses).not.toHaveBeenCalledWith("cart_1", {
      email: PLACEHOLDER,
    });
  });
});
