import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const { pathname } = vi.hoisted(() => ({ pathname: { current: "/" } }));

vi.mock("next/navigation", () => ({
  usePathname: () => pathname.current,
}));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));

import GlobalError from "@/app/global-error";

function renderAt(path: string) {
  pathname.current = path;
  render(<GlobalError error={new Error("boom")} reset={vi.fn()} />);
}

describe("GlobalError", () => {
  it.each([
    ["/ru/ru/products", "Что-то пошло не так", "Попробовать снова"],
    ["/de/de", "Etwas ist schiefgelaufen", "Erneut versuchen"],
    // No language in the address: the default one.
    ["/", "Что-то пошло не так", "Попробовать снова"],
  ])("speaks the language of %s", (path, title, retry) => {
    renderAt(path);

    expect(screen.getByRole("heading", { name: title })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: retry })).toBeInTheDocument();
  });
});
