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
  typedEmail: "",
  address: null as null | {
    onEmailBlur: (email: string) => Promise<void>;
    onAutoSave: (data: {
      email: string;
      shipping_address?: unknown;
      shipping_address_id?: string;
    }) => Promise<void>;
  },
  // The props the payment section was last rendered with.
  payment: null as null | {
    onInstallmentsChange: (value: boolean) => void;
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
    PaymentSection: React.forwardRef(function PaymentSectionMock(
      props: NonNullable<typeof mocks.payment>,
      ref,
    ) {
      React.useImperativeHandle(ref, () => ({ submit: mocks.submit }));
      mocks.payment = props;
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

function cartWith(email: string | null, requirements: unknown[] = []): Cart {
  return {
    id: "cart_1",
    email,
    items: [{ id: "li_1", quantity: 1 }],
    shipping_address: null,
    requirements,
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

// A save the page must wait for at Pay. It settles only when the returned
// function is called.
function holdEmailSave() {
  let finishSave!: (value: unknown) => void;
  mocks.updateOrderAddresses.mockImplementationOnce(
    () => new Promise((resolve) => (finishSave = resolve)),
  );
  return () => finishSave({ success: true, cart: cartWith(REAL) });
}

describe("checkout pay button lock", () => {
  beforeEach(() => {
    mocks.submit.mockReset().mockResolvedValue(undefined);
    mocks.updateOrderAddresses.mockReset().mockResolvedValue({ success: true });
    mocks.getCheckoutOrder.mockReset();
    mocks.typedEmail = "";
    mocks.address = null;
    mocks.payment = null;
  });

  it("submits once when Pay is clicked twice while an email save is pending", async () => {
    renderCheckout(cartWith(null), PLACEHOLDER);
    const finish = holdEmailSave();
    mocks.typedEmail = REAL;

    const blur = mocks.address?.onEmailBlur(REAL);
    fireEvent.click(screen.getByRole("button", { name: "payNow" }));
    fireEvent.click(screen.getByRole("button", { name: "processing" }));
    await act(async () => {
      finish();
      await blur;
    });

    await waitFor(() => expect(mocks.submit).toHaveBeenCalledTimes(1));
    expect(mocks.updateOrderAddresses).toHaveBeenCalledTimes(1);
  });

  it("disables the button right after the first click", async () => {
    renderCheckout(cartWith(null), PLACEHOLDER);
    holdEmailSave();
    mocks.typedEmail = REAL;

    void mocks.address?.onEmailBlur(REAL);
    fireEvent.click(screen.getByRole("button", { name: "payNow" }));

    expect(screen.getByRole("button", { name: "processing" })).toBeDisabled();
  });

  it("reopens the button and does not submit when an address is missing", async () => {
    renderCheckout(
      cartWith(REAL, [
        {
          step: "address",
          field: "shipping_address",
          message: "Add an address",
        },
      ]),
      REAL,
    );

    fireEvent.click(screen.getByRole("button", { name: "payNow" }));

    await waitFor(() => expect(mocks.getCheckoutOrder).toHaveBeenCalled());
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "payNow" })).toBeEnabled(),
    );
    expect(mocks.submit).not.toHaveBeenCalled();
  });

  it("shows the save timeout error and does not submit when a save never ends", async () => {
    vi.useFakeTimers();
    try {
      renderCheckout(cartWith(null), PLACEHOLDER);
      holdEmailSave();
      mocks.typedEmail = REAL;

      void mocks.address?.onEmailBlur(REAL);
      fireEvent.click(screen.getByRole("button", { name: "payNow" }));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(0);
        await vi.advanceTimersByTimeAsync(15_000);
      });

      expect(screen.getByText("paySaveTimeout")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "payNow" })).toBeEnabled();
      expect(mocks.submit).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("reopens the button with an error when the payment throws", async () => {
    renderCheckout(cartWith(REAL), REAL);
    mocks.submit.mockRejectedValueOnce(new Error("payment failed"));

    fireEvent.click(screen.getByRole("button", { name: "payNow" }));

    await waitFor(() =>
      expect(screen.getByText("generalError")).toBeInTheDocument(),
    );
    expect(screen.getByRole("button", { name: "payNow" })).toBeEnabled();
  });

  it("reopens the button when the payment section reports an error without throwing", async () => {
    renderCheckout(cartWith(REAL), REAL);
    mocks.submit.mockResolvedValueOnce({ error: "failedToSaveBilling" });

    fireEvent.click(screen.getByRole("button", { name: "payNow" }));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "payNow" })).toBeEnabled(),
    );
    expect(mocks.submit).toHaveBeenCalledTimes(1);
  });

  it("reopens the button when the page comes back from the back-forward cache", async () => {
    renderCheckout(cartWith(REAL), REAL);
    mocks.submit.mockReturnValue(new Promise(() => {}));

    fireEvent.click(screen.getByRole("button", { name: "payNow" }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "processing" })).toBeDisabled(),
    );

    const restored = new Event("pageshow") as Event & { persisted: boolean };
    Object.defineProperty(restored, "persisted", { value: false });
    act(() => {
      window.dispatchEvent(restored);
    });
    expect(screen.getByRole("button", { name: "processing" })).toBeDisabled();

    const fromCache = new Event("pageshow") as Event & { persisted: boolean };
    Object.defineProperty(fromCache, "persisted", { value: true });
    act(() => {
      window.dispatchEvent(fromCache);
    });
    expect(screen.getByRole("button", { name: "payNow" })).toBeEnabled();
  });

  it("shows the installments opening text while an installments payment is sent", async () => {
    renderCheckout(cartWith(REAL), REAL);
    mocks.submit.mockReturnValue(new Promise(() => {}));
    act(() => {
      mocks.payment?.onInstallmentsChange(true);
    });

    fireEvent.click(
      screen.getByRole("button", { name: "installmentsContinue" }),
    );

    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "installmentsOpening" }),
      ).toBeDisabled(),
    );
  });
});
