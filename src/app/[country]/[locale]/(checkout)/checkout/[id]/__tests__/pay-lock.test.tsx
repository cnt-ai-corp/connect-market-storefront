import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  submit: vi.fn(),
  flush: vi.fn(),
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
    PurchaseOrderSection: React.forwardRef(
      function PurchaseOrderSectionMock(_props, ref) {
        React.useImperativeHandle(ref, () => ({
          flush: () => mocks.flush(),
        }));
        return null;
      },
    ),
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
    mocks.flush.mockReset().mockResolvedValue(true);
    mocks.updateOrderAddresses.mockReset().mockResolvedValue({ success: true });
    mocks.getCheckoutOrder.mockReset();
    mocks.typedEmail = "";
    mocks.address = null;
    mocks.payment = null;
    // jsdom has no scrollIntoView, and the page calls it after a failed Pay.
    Element.prototype.scrollIntoView =
      vi.fn<(arg?: boolean | ScrollIntoViewOptions) => void>();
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

  it("shows a payment error the payment section did not show itself, once", async () => {
    renderCheckout(cartWith(REAL), REAL);
    mocks.submit.mockResolvedValueOnce({ error: "Card was refused" });

    fireEvent.click(screen.getByRole("button", { name: "payNow" }));

    await waitFor(() =>
      expect(screen.getByText("Card was refused")).toBeInTheDocument(),
    );
    expect(screen.getAllByText("Card was refused")).toHaveLength(1);
    expect(screen.getByRole("button", { name: "payNow" })).toBeEnabled();
  });

  it("does not repeat a payment error the payment section already shows", async () => {
    renderCheckout(cartWith(REAL), REAL);
    mocks.submit.mockResolvedValueOnce({
      error: "Gateway refused",
      shown: true,
    });

    fireEvent.click(screen.getByRole("button", { name: "payNow" }));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "payNow" })).toBeEnabled(),
    );
    expect(screen.queryByText("Gateway refused")).not.toBeInTheDocument();
  });

  it.each([
    [
      "the purchase order flush",
      "paySaveTimeout",
      () => mocks.flush.mockReturnValueOnce(new Promise(() => {})),
    ],
    [
      "the email write",
      "paySaveTimeout",
      () =>
        mocks.updateOrderAddresses.mockImplementationOnce(
          () => new Promise(() => {}),
        ),
    ],
    [
      "the cart read",
      "failedToLoadCheckout",
      () => mocks.getCheckoutOrder.mockReturnValueOnce(new Promise(() => {})),
    ],
  ])(
    "gives up after 15 seconds when %s never ends",
    async (_step, message, hang) => {
      vi.useFakeTimers();
      try {
        // A company cart shows the purchase order section, whose flush is the
        // first step.
        renderCheckout(
          { ...cartWith(null), company_id: "company_1" } as Cart,
          REAL,
        );
        hang();

        fireEvent.click(screen.getByRole("button", { name: "payNow" }));
        await act(async () => {
          await vi.advanceTimersByTimeAsync(0);
          await vi.advanceTimersByTimeAsync(15_000);
        });

        expect(screen.getByText(message)).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "payNow" })).toBeEnabled();
        expect(mocks.submit).not.toHaveBeenCalled();
      } finally {
        vi.useRealTimers();
      }
    },
  );

  it("reads the cart again before comparing the email after an email write timed out", async () => {
    vi.useFakeTimers();
    try {
      renderCheckout(cartWith(null), REAL);
      mocks.updateOrderAddresses.mockImplementationOnce(
        () => new Promise(() => {}),
      );

      fireEvent.click(screen.getByRole("button", { name: "payNow" }));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(0);
        await vi.advanceTimersByTimeAsync(15_000);
      });
      expect(screen.getByText("paySaveTimeout")).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }

    // The timed-out write did land, so the cart now holds the new email.
    mocks.getCheckoutOrder.mockResolvedValue(cartWith(REAL));
    fireEvent.click(screen.getByRole("button", { name: "payNow" }));

    await waitFor(() => expect(mocks.submit).toHaveBeenCalledTimes(1));
    expect(mocks.updateOrderAddresses).toHaveBeenCalledTimes(1);
  });

  describe("scrolling to the page error", () => {
    const scrollIntoView =
      vi.fn<(arg?: boolean | ScrollIntoViewOptions) => void>();
    let previous: typeof Element.prototype.scrollIntoView;

    beforeEach(() => {
      scrollIntoView.mockClear();
      previous = Element.prototype.scrollIntoView;
      Element.prototype.scrollIntoView = scrollIntoView;
    });

    afterEach(() => {
      Element.prototype.scrollIntoView = previous;
    });

    it("scrolls the error into view after each Pay press that did not start", async () => {
      renderCheckout(cartWith(REAL), REAL);
      mocks.submit.mockResolvedValue({ error: "Card was refused" });

      fireEvent.click(screen.getByRole("button", { name: "payNow" }));
      await waitFor(() => expect(scrollIntoView).toHaveBeenCalledTimes(1));
      expect(scrollIntoView).toHaveBeenCalledWith({ block: "start" });

      fireEvent.click(screen.getByRole("button", { name: "payNow" }));
      await waitFor(() => expect(scrollIntoView).toHaveBeenCalledTimes(2));
    });

    it("does not scroll when the payment section already showed the error", async () => {
      renderCheckout(cartWith(REAL), REAL);
      mocks.submit.mockResolvedValueOnce({ error: "x", shown: true });

      fireEvent.click(screen.getByRole("button", { name: "payNow" }));
      await waitFor(() => expect(mocks.submit).toHaveBeenCalledTimes(1));
      await waitFor(() =>
        expect(screen.getByRole("button", { name: "payNow" })).toBeEnabled(),
      );
      expect(scrollIntoView).not.toHaveBeenCalled();
    });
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
