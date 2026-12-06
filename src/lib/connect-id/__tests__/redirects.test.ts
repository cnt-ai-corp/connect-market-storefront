import { afterEach, describe, expect, it, vi } from "vitest";
import { basePathFor, errorPath, siteUrl } from "../redirects";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("basePathFor", () => {
  it("uses the route's country and locale", () => {
    expect(basePathFor({ country: "US", locale: "en" })).toBe("/us/en");
    expect(basePathFor({ country: "gb", locale: "en-GB" })).toBe("/gb/en-GB");
  });

  it("falls back to the store default for anything else", () => {
    vi.stubEnv("NEXT_PUBLIC_DEFAULT_COUNTRY", "de");
    vi.stubEnv("NEXT_PUBLIC_DEFAULT_LOCALE", "de");
    expect(basePathFor({ country: "..", locale: "en" })).toBe("/de/de");
    expect(basePathFor({ country: "us", locale: "%2F%2Fx" })).toBe("/de/de");
  });
});

describe("siteUrl", () => {
  it("builds on the configured site URL, not the request host", () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://market.example/");
    expect(siteUrl(errorPath("/us/en"), "http://0.0.0.0:3001").href).toBe(
      "https://market.example/us/en/account?error=connect_id",
    );
  });
});
