import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next-intl", () => ({
  useLocale: () => "en",
  useTranslations: () => (key: string) => key,
}));

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ logout: vi.fn() }),
}));

vi.mock("@/contexts/CartContext", () => ({
  CartProvider: ({ children }: { children: React.ReactNode }) => children,
  useCart: () => ({ itemCount: 0 }),
}));

vi.mock("@/components/cart/CartDrawer", () => ({
  CartDrawer: () => null,
}));

vi.mock("@/components/layout/SkipLink", () => ({
  SkipLink: () => null,
  MainContent: ({ children }: { children: React.ReactNode }) => children,
}));

vi.mock("@/lib/data/customer", () => ({
  getCustomer: vi.fn(),
}));

vi.mock("@/lib/data/wholesale", () => ({
  getWholesaleChannel: vi.fn().mockResolvedValue({
    storefront_access: "login_required",
  }),
}));

vi.mock("@/lib/wholesale", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/wholesale")>()),
  isWholesaleApproved: () => false,
}));

import { getCustomer } from "@/lib/data/customer";
import { WholesaleGate } from "../WholesaleGate";

const getCustomerMock = vi.mocked(getCustomer);

async function renderPendingFor(customer: {
  email: string;
  first_name?: string | null;
  last_name?: string | null;
}) {
  getCustomerMock.mockResolvedValue(customer as never);
  const ui = await WholesaleGate({
    basePath: "/us/en",
    children: () => null,
  });
  return render(ui);
}

describe("wholesale application for a buyer without an email", () => {
  beforeEach(() => {
    getCustomerMock.mockReset();
  });

  it("hides the placeholder address from the name and the email row", async () => {
    const { container } = await renderPendingFor({
      email: "1234567@cnt.me",
      first_name: null,
      last_name: null,
    });

    expect(screen.queryByText("pending.emailLabel")).not.toBeInTheDocument();
    expect(screen.queryByText("pending.nameLabel")).not.toBeInTheDocument();
    expect(container.textContent).not.toContain("1234567@cnt.me");
    expect(screen.queryByText("pending.support")).not.toBeInTheDocument();
  });

  it("hides the placeholder address even when the name is missing", async () => {
    const { container } = await renderPendingFor({
      email: "guest-9f8e@no-email.id.cnt.me",
      first_name: "Ada",
      last_name: "Lovelace",
    });

    expect(screen.getByText("Ada Lovelace")).toBeInTheDocument();
    expect(container.textContent).not.toContain("no-email.id.cnt.me");
  });

  it("shows a real email in the email row", async () => {
    await renderPendingFor({
      email: "buyer@shop.test",
      first_name: "Ada",
      last_name: "Lovelace",
    });

    expect(screen.getByText("pending.emailLabel")).toBeInTheDocument();
    expect(screen.getByText("buyer@shop.test")).toBeInTheDocument();
    expect(screen.getByText("Ada Lovelace")).toBeInTheDocument();
  });

  it("shows a real email as the name when the buyer has no name", async () => {
    await renderPendingFor({
      email: "buyer@shop.test",
      first_name: null,
      last_name: null,
    });

    expect(screen.getAllByText("buyer@shop.test")).toHaveLength(2);
  });
});
