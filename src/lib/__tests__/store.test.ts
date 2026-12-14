import { afterEach, describe, expect, it, vi } from "vitest";
import { getDefaultCountry, getDefaultLocale } from "@/lib/store";

describe("store defaults", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("starts a store without settings in Russia and in Russian", () => {
    vi.stubEnv("NEXT_PUBLIC_DEFAULT_COUNTRY", "");
    vi.stubEnv("NEXT_PUBLIC_DEFAULT_LOCALE", "");

    expect(getDefaultCountry()).toBe("ru");
    expect(getDefaultLocale()).toBe("ru");
  });

  it("keeps the configured country and language", () => {
    vi.stubEnv("NEXT_PUBLIC_DEFAULT_COUNTRY", "DE");
    vi.stubEnv("NEXT_PUBLIC_DEFAULT_LOCALE", "de");

    expect(getDefaultCountry()).toBe("de");
    expect(getDefaultLocale()).toBe("de");
  });
});
