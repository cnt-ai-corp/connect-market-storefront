import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PendingInstallmentNotice } from "../PendingInstallmentNotice";

const locale = vi.hoisted(() => ({ value: "ru" }));

vi.mock("next-intl", () => ({
  useLocale: () => locale.value,
}));

const CART = "cart_abc123";
const PATH = "/ru/ru/confirm-payment/cart_abc123?session=ps_xyz789";

function answer(body: unknown, ok = true): Response {
  return {
    ok,
    json: async () => body,
  } as unknown as Response;
}

describe("PendingInstallmentNotice", () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    locale.value = "ru";
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("shows the text and a link to the path the server gave", async () => {
    fetchMock.mockResolvedValue(answer({ path: PATH }));

    render(<PendingInstallmentNotice cartId={CART} />);

    expect(
      await screen.findByText(
        "Договор рассрочки по этой корзине уже подписан. Завершите покупку по нему.",
      ),
    ).toBeTruthy();
    const link = screen.getByRole("link", { name: "Вернуться к договору" });
    expect(link.getAttribute("href")).toBe(PATH);
    expect(fetchMock).toHaveBeenCalledWith(
      `/api/installments/pending?cart=${CART}`,
      expect.objectContaining({ cache: "no-store" }),
    );
  });

  it.each([
    ["a null path", () => Promise.resolve(answer({ path: null }))],
    ["a 503 answer", () => Promise.resolve(answer(null, false))],
    ["a network error", () => Promise.reject(new TypeError("offline"))],
  ])("shows nothing for %s", async (_name, reply) => {
    fetchMock.mockImplementation(reply);

    render(<PendingInstallmentNotice cartId={CART} />);

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it.each(["//evil.example", "https://evil.example"])(
    "shows nothing for the unsafe path %s",
    async (unsafe) => {
      fetchMock.mockResolvedValue(answer({ path: unsafe }));

      render(<PendingInstallmentNotice cartId={CART} />);

      await waitFor(() => expect(fetchMock).toHaveBeenCalled());
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(screen.queryByRole("status")).toBeNull();
      expect(screen.queryByRole("link")).toBeNull();
    },
  );

  it("does not ask the server when the language is not Russian", async () => {
    locale.value = "en";

    const { container } = render(<PendingInstallmentNotice cartId={CART} />);

    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(container.innerHTML).toBe("");
  });
});
