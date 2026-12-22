import type { Cart, Country } from "@spree/sdk";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createRef } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next-intl", () => ({
  useLocale: () => "en",
  useTranslations: () => (key: string) => key,
}));

import {
  AddressSection,
  type AddressSectionHandle,
} from "@/components/checkout/AddressSection";
import type { User } from "@/contexts/AuthContext";

const countries = [{ iso: "US", name: "United States" }] as Country[];

const user: User = {
  id: "cus_1",
  email: "buyer@example.com",
  first_name: "Ada",
  last_name: "Lovelace",
};

function cartWith(overrides: Partial<Cart> = {}): Cart {
  return {
    id: "cart_1",
    email: null,
    shipping_address: null,
    ...overrides,
  } as unknown as Cart;
}

function renderSection(
  props: Partial<React.ComponentProps<typeof AddressSection>> = {},
) {
  const onAutoSave = vi.fn().mockResolvedValue(undefined);
  const onEmailBlur = vi.fn().mockResolvedValue(undefined);
  const defaults: React.ComponentProps<typeof AddressSection> = {
    cart: cartWith(),
    countries,
    selectableAddresses: [],
    isAuthenticated: true,
    signInUrl: "/us/en/account",
    fetchStates: vi.fn().mockResolvedValue([]),
    onEmailBlur,
    onAutoSave,
    user: null,
  };
  const view = render(<AddressSection {...defaults} {...props} />);
  return {
    ...view,
    onAutoSave,
    rerenderWith: (
      next: Partial<React.ComponentProps<typeof AddressSection>>,
    ) => view.rerender(<AddressSection {...defaults} {...props} {...next} />),
  };
}

function fillAddress() {
  fireEvent.change(document.getElementById("ship-last_name") as HTMLElement, {
    target: { value: "Lovelace" },
  });
  fireEvent.change(document.getElementById("ship-address1") as HTMLElement, {
    target: { value: "1 Main St" },
  });
  fireEvent.change(document.getElementById("ship-city") as HTMLElement, {
    target: { value: "New York" },
  });
  fireEvent.change(document.getElementById("ship-postal_code") as HTMLElement, {
    target: { value: "10001" },
  });
}

describe("AddressSection email for a signed-in customer", () => {
  it("shows the account email once it loads on a fresh render of checkout", () => {
    // Reload: the cart has no email yet and the account arrives after mount.
    const { rerenderWith } = renderSection({ user: null });
    const input = screen.getByPlaceholderText("emailAddress");
    expect(input).toHaveValue("");
    expect(input).not.toBeDisabled();

    rerenderWith({ user });

    expect(input).toHaveValue("buyer@example.com");
    expect(input).toBeDisabled();
    expect(screen.getByText("usingAccountEmail")).toBeInTheDocument();
  });

  it("saves the typed address with the account email", async () => {
    const { rerenderWith, onAutoSave } = renderSection({ user: null });
    rerenderWith({ user });

    fillAddress();
    fireEvent.focusOut(
      document.getElementById("ship-postal_code") as HTMLElement,
    );

    await waitFor(() => expect(onAutoSave).toHaveBeenCalledTimes(1));
    expect(onAutoSave.mock.calls[0][0]).toMatchObject({
      email: "buyer@example.com",
      shipping_address: expect.objectContaining({ address1: "1 Main St" }),
    });
  });

  it("saves the saved address the buyer picked before the account email loaded", async () => {
    const addressA = {
      id: "addr_a",
      first_name: "Ada",
      last_name: "Lovelace",
      address1: "1 Main St",
      city: "New York",
      postal_code: "10001",
      country_iso: "US",
      is_default_shipping: true,
    };
    const addressB = {
      ...addressA,
      id: "addr_b",
      address1: "2 Side St",
      postal_code: "10002",
      is_default_shipping: false,
    };
    const { rerenderWith, onAutoSave } = renderSection({
      user: null,
      selectableAddresses: [
        addressA,
        addressB,
      ] as unknown as React.ComponentProps<
        typeof AddressSection
      >["selectableAddresses"],
    });

    // Nothing is saved while there is no email to send.
    fireEvent.click(screen.getAllByRole("radio")[1]);
    expect(onAutoSave).not.toHaveBeenCalled();

    rerenderWith({ user });

    await waitFor(() => expect(onAutoSave).toHaveBeenCalledTimes(1));
    expect(onAutoSave.mock.calls[0][0]).toEqual({
      email: "buyer@example.com",
      shipping_address_id: "addr_b",
    });
  });

  it("lets a guest type their own email", () => {
    renderSection({ isAuthenticated: false });
    const input = screen.getByPlaceholderText("emailOptional");
    fireEvent.change(input, { target: { value: "guest@example.com" } });

    expect(input).toHaveValue("guest@example.com");
    expect(input).not.toBeDisabled();
    expect(screen.queryByText("usingAccountEmail")).not.toBeInTheDocument();
  });
});

const guestAddressPattern = /^guest-.+@no-email\.id\.cnt\.me$/;

describe("AddressSection email for a guest without an email", () => {
  it("saves the cart under a placeholder address, and keeps it on the next save", async () => {
    const { onAutoSave } = renderSection({ isAuthenticated: false });

    fillAddress();
    fireEvent.focusOut(
      document.getElementById("ship-postal_code") as HTMLElement,
    );
    await waitFor(() => expect(onAutoSave).toHaveBeenCalledTimes(1));
    const firstEmail = onAutoSave.mock.calls[0][0].email;
    expect(firstEmail).toMatch(guestAddressPattern);

    fireEvent.change(document.getElementById("ship-address1") as HTMLElement, {
      target: { value: "2 Side St" },
    });
    fireEvent.focusOut(
      document.getElementById("ship-postal_code") as HTMLElement,
    );
    await waitFor(() => expect(onAutoSave).toHaveBeenCalledTimes(2));
    expect(onAutoSave.mock.calls[1][0].email).toBe(firstEmail);
  });

  it("starts empty when the cart already holds a placeholder, and saves that same address", async () => {
    const cartEmail = "guest-1f2e3d4c@no-email.id.cnt.me";
    const { onAutoSave } = renderSection({
      isAuthenticated: false,
      cart: cartWith({ email: cartEmail }),
    });

    expect(screen.getByPlaceholderText("emailOptional")).toHaveValue("");

    fillAddress();
    fireEvent.focusOut(
      document.getElementById("ship-postal_code") as HTMLElement,
    );
    await waitFor(() => expect(onAutoSave).toHaveBeenCalledTimes(1));
    expect(onAutoSave.mock.calls[0][0].email).toBe(cartEmail);
  });

  it("saves a typed email, then swaps back to the placeholder when it is erased", async () => {
    const onEmailBlur = vi.fn().mockResolvedValue(undefined);
    const { onAutoSave } = renderSection({
      isAuthenticated: false,
      onEmailBlur,
    });
    const input = screen.getByPlaceholderText("emailOptional");

    fireEvent.change(input, { target: { value: "guest@example.com" } });
    fillAddress();
    fireEvent.focusOut(
      document.getElementById("ship-postal_code") as HTMLElement,
    );
    await waitFor(() => expect(onAutoSave).toHaveBeenCalledTimes(1));
    expect(onAutoSave.mock.calls[0][0].email).toBe("guest@example.com");

    fireEvent.change(input, { target: { value: "" } });
    fireEvent.blur(input);
    await waitFor(() => expect(onAutoSave).toHaveBeenCalledTimes(2));
    expect(onAutoSave.mock.calls[1][0].email).toMatch(guestAddressPattern);
  });

  it("sends the placeholder through onEmailBlur while the address is incomplete", () => {
    const onEmailBlur = vi.fn().mockResolvedValue(undefined);
    renderSection({ isAuthenticated: false, onEmailBlur });
    const input = screen.getByPlaceholderText("emailOptional");

    fireEvent.blur(input);

    expect(onEmailBlur).toHaveBeenCalledWith(
      expect.stringMatching(guestAddressPattern),
    );
  });
});

describe("AddressSection with a placeholder account email", () => {
  it("shows the no-email text instead of the address, and saves the account email", async () => {
    const syntheticUser: User = { ...user, email: "1234567@cnt.me" };
    const { onAutoSave } = renderSection({ user: syntheticUser });

    expect(screen.getByText("accountWithoutEmail")).toBeInTheDocument();
    expect(
      screen.queryByDisplayValue("1234567@cnt.me"),
    ).not.toBeInTheDocument();

    fillAddress();
    fireEvent.focusOut(
      document.getElementById("ship-postal_code") as HTMLElement,
    );
    await waitFor(() => expect(onAutoSave).toHaveBeenCalledTimes(1));
    expect(onAutoSave.mock.calls[0][0].email).toBe("1234567@cnt.me");
  });
});

describe("AddressSection phone field", () => {
  it("makes the phone required for a guest with no email, and optional once an email is typed", () => {
    renderSection({ isAuthenticated: false });
    const phone = document.getElementById("ship-phone") as HTMLElement;

    expect(phone).toHaveAttribute("aria-label", "phoneRequired");
    expect(phone).toHaveAttribute("placeholder", "phoneRequired");
    expect(phone).toHaveAttribute("aria-required", "true");

    fireEvent.change(screen.getByPlaceholderText("emailOptional"), {
      target: { value: "guest@example.com" },
    });

    expect(phone).toHaveAttribute("aria-label", "phone");
    expect(phone).not.toHaveAttribute("aria-required");
  });

  it("makes the phone required for a signed-in customer with a placeholder email", () => {
    renderSection({ user: { ...user, email: "1234567@cnt.me" } });
    const phone = document.getElementById("ship-phone") as HTMLElement;

    expect(phone).toHaveAttribute("aria-label", "phoneRequired");
    expect(phone).toHaveAttribute("aria-required", "true");
  });

  it("keeps the phone optional for a signed-in customer with a real email", () => {
    renderSection({ user });
    const phone = document.getElementById("ship-phone") as HTMLElement;

    expect(phone).toHaveAttribute("aria-label", "phone");
    expect(phone).not.toHaveAttribute("aria-required");
  });
});

describe("AddressSection phone field with saved addresses", () => {
  const savedAddress = {
    id: "addr_a",
    first_name: "Ada",
    last_name: "Lovelace",
    address1: "1 Main St",
    city: "New York",
    postal_code: "10001",
    country_iso: "US",
    is_default_shipping: true,
  } as unknown as React.ComponentProps<
    typeof AddressSection
  >["selectableAddresses"][number];

  function chooseDifferentAddress() {
    const radios = screen.getAllByRole("radio");
    fireEvent.click(radios[radios.length - 1]);
  }

  it("requires the phone for a signed-in customer with a placeholder email", () => {
    renderSection({
      user: { ...user, email: "1234567@no-email.id.cnt.me" },
      selectableAddresses: [savedAddress],
    });
    chooseDifferentAddress();
    const phone = document.getElementById("ship-phone") as HTMLElement;

    expect(phone).toHaveAttribute("aria-label", "phoneRequired");
    expect(phone).toHaveAttribute("aria-required", "true");
  });

  it("keeps the phone optional for a signed-in customer with a real email", () => {
    renderSection({ user, selectableAddresses: [savedAddress] });
    chooseDifferentAddress();
    const phone = document.getElementById("ship-phone") as HTMLElement;

    expect(phone).toHaveAttribute("aria-label", "phone");
    expect(phone).not.toHaveAttribute("aria-required");
  });
});

describe("AddressSection email for a signed-in buyer whose account email is a placeholder", () => {
  const placeholderUser: User = { ...user, email: "1234567@cnt.me" };
  const savedAddress = {
    id: "addr_a",
    first_name: "Ada",
    last_name: "Lovelace",
    address1: "1 Main St",
    city: "New York",
    postal_code: "10001",
    country_iso: "US",
    is_default_shipping: true,
  } as unknown as React.ComponentProps<
    typeof AddressSection
  >["selectableAddresses"][number];

  it("shows an empty, enabled email field with the no-email note", () => {
    renderSection({ user: placeholderUser });
    const input = screen.getByPlaceholderText("emailOptional");

    expect(input).toHaveValue("");
    expect(input).not.toBeDisabled();
    expect(screen.getByText("accountWithoutEmail")).toBeInTheDocument();
  });

  it("keeps the typed email on blur and when the address is saved", async () => {
    const onEmailBlur = vi.fn().mockResolvedValue(undefined);
    const { onAutoSave } = renderSection({
      user: placeholderUser,
      onEmailBlur,
    });
    const input = screen.getByPlaceholderText("emailOptional");

    fireEvent.change(input, { target: { value: "buyer2@shop.test" } });
    expect(input).toHaveValue("buyer2@shop.test");
    expect(screen.queryByText("accountWithoutEmail")).not.toBeInTheDocument();

    fireEvent.blur(input);
    expect(onEmailBlur).toHaveBeenCalledWith("buyer2@shop.test");

    fillAddress();
    fireEvent.focusOut(
      document.getElementById("ship-postal_code") as HTMLElement,
    );
    await waitFor(() => expect(onAutoSave).toHaveBeenCalledTimes(1));
    expect(onAutoSave.mock.calls[0][0].email).toBe("buyer2@shop.test");
    expect(input).toHaveValue("buyer2@shop.test");
  });

  it("saves the saved address with the placeholder account email, and requires the phone", async () => {
    const { onAutoSave } = renderSection({
      user: placeholderUser,
      selectableAddresses: [savedAddress],
    });

    await waitFor(() => expect(onAutoSave).toHaveBeenCalledTimes(1));
    expect(onAutoSave.mock.calls[0][0]).toEqual({
      email: "1234567@cnt.me",
      shipping_address_id: "addr_a",
    });

    const radios = screen.getAllByRole("radio");
    fireEvent.click(radios[radios.length - 1]);
    const phone = document.getElementById("ship-phone") as HTMLElement;
    expect(phone).toHaveAttribute("aria-label", "phoneRequired");
    expect(phone).toHaveAttribute("aria-required", "true");
  });
});

describe("AddressSection email for a signed-in buyer with a real account email", () => {
  it("locks the field to the account email", () => {
    renderSection({ user });
    const input = screen.getByPlaceholderText("emailAddress");

    expect(input).toHaveValue("buyer@example.com");
    expect(input).toBeDisabled();
    expect(screen.queryByText("accountWithoutEmail")).not.toBeInTheDocument();
  });
});

describe("AddressSection handle for the email at Pay", () => {
  it("returns the email a placeholder-account buyer typed, without the placeholder", () => {
    const handle = createRef<AddressSectionHandle>();
    renderSection({
      ref: handle,
      user: { ...user, email: "1234567@cnt.me" },
    });
    expect(handle.current?.getEmail()).toBe("");

    fireEvent.change(screen.getByPlaceholderText("emailOptional"), {
      target: { value: "  typed@shop.test " },
    });
    expect(handle.current?.getEmail()).toBe("typed@shop.test");
  });

  it("returns the account email for a buyer with a real one", () => {
    const handle = createRef<AddressSectionHandle>();
    renderSection({ ref: handle, user });
    expect(handle.current?.getEmail()).toBe("buyer@example.com");
  });
});
