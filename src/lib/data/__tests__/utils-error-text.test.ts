import { describe, expect, it, vi } from "vitest";

vi.mock("next-intl/server", () => ({
  getTranslations: async () => (key: string) => `t:${key}`,
}));

vi.mock("@/lib/spree", () => ({
  getLocaleOptions: async () => ({ locale: "en", country: "us" }),
}));

vi.mock("@/lib/store", () => ({
  getDefaultLocale: () => "en",
}));

import { errorText } from "@/lib/data/utils";

describe("errorText", () => {
  it("shows the server's own text for a 4xx refusal", async () => {
    const error = Object.assign(new Error("Out of stock"), { status: 422 });

    expect(await errorText(error, "completeOrder")).toBe("Out of stock");
  });

  it("hides the English text of a 5xx error and gives the shared server text, not the action's fallback", async () => {
    const error = Object.assign(new Error("Internal server error"), {
      status: 500,
    });

    expect(await errorText(error, "completeOrder")).toBe("t:serverUnavailable");
  });

  it("gives the translated fallback for a network TypeError", async () => {
    expect(
      await errorText(new TypeError("fetch failed"), "completeOrder"),
    ).toBe("t:completeOrder");
  });

  it("shows a plain error's own text when it has no status", async () => {
    expect(await errorText(new Error("Plain"), "completeOrder")).toBe("Plain");
  });
});
