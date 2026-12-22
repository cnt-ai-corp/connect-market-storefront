import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import messages from "../../../../../messages/ru.json";

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));

vi.mock("next-intl", () => ({
  useTranslations: (namespace: keyof typeof messages) => (key: string) =>
    (messages[namespace] as Record<string, string>)[key],
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

import StorefrontError from "./error";

describe("StorefrontError", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows the connection message without the raw error text", () => {
    render(
      <StorefrontError
        error={new Error("connect ECONNREFUSED 10.0.0.5:3000")}
        reset={vi.fn()}
      />,
    );

    expect(screen.getByText("Не удалось загрузить страницу")).toBeVisible();
    expect(
      screen.getByText("Проверьте связь и попробуйте ещё раз."),
    ).toBeVisible();
    expect(screen.queryByText(/ECONNREFUSED/)).toBeNull();
  });

  it("refreshes the route and resets the boundary on retry", () => {
    const reset = vi.fn();
    render(<StorefrontError error={new Error("boom")} reset={reset} />);

    fireEvent.click(screen.getByRole("button", { name: "Повторить" }));

    expect(refresh).toHaveBeenCalledOnce();
    expect(reset).toHaveBeenCalledOnce();
  });
});
