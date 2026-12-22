import { SpreeError } from "@spree/sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { categoryGet } = vi.hoisted(() => ({ categoryGet: vi.fn() }));

vi.mock("@/lib/spree", () => ({
  getClient: () => ({ categories: { get: categoryGet } }),
  getAccessToken: vi.fn().mockResolvedValue(undefined),
  getLocaleOptions: vi.fn().mockResolvedValue({ country: "us", locale: "en" }),
}));

vi.mock("next/cache", () => ({
  cacheLife: vi.fn(),
  cacheTag: vi.fn(),
}));

import { cacheLife } from "next/cache";
import { cachedGetCategory } from "@/lib/data/categories";

const options = { country: "us", locale: "en" };

function apiError(status: number): SpreeError {
  return new SpreeError(
    { error: { code: "error", message: "Store API error" } },
    status,
  );
}

describe("cachedGetCategory", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns the category and keeps it for the full TTL", async () => {
    categoryGet.mockResolvedValueOnce({ id: "ctg_1", permalink: "shirts" });

    await expect(
      cachedGetCategory("shirts", undefined, options),
    ).resolves.toEqual({ id: "ctg_1", permalink: "shirts" });
    expect(cacheLife).toHaveBeenLastCalledWith("tenMinutes");
  });

  it("returns null only for a real Store API 404, cached briefly", async () => {
    categoryGet.mockRejectedValueOnce(apiError(404));

    await expect(
      cachedGetCategory("gone", undefined, options),
    ).resolves.toBeNull();
    expect(cacheLife).toHaveBeenLastCalledWith("seconds");
  });

  it("throws on a server error instead of returning null", async () => {
    categoryGet.mockRejectedValueOnce(apiError(500));

    await expect(
      cachedGetCategory("broken", undefined, options),
    ).rejects.toThrow(SpreeError);
  });

  it("throws on a network failure instead of returning null", async () => {
    categoryGet.mockRejectedValueOnce(new TypeError("fetch failed"));

    await expect(cachedGetCategory("slow", undefined, options)).rejects.toThrow(
      "fetch failed",
    );
  });
});
