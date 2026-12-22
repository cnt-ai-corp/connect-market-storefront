import { SpreeError } from "@spree/sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { productGet } = vi.hoisted(() => ({ productGet: vi.fn() }));

vi.mock("@/lib/spree", () => ({
  cacheTagSuffix: () => "",
  DEFAULT_SURFACE: "dtc",
  getClientForSurface: () => ({ products: { get: productGet } }),
  getAccessToken: vi.fn().mockResolvedValue(undefined),
  getLocaleOptions: vi.fn().mockResolvedValue({ country: "us", locale: "en" }),
}));

vi.mock("next/cache", () => ({
  cacheLife: vi.fn(),
  cacheTag: vi.fn(),
}));

import { cacheLife } from "next/cache";
import { cachedGetProduct } from "@/lib/data/products";

const options = { country: "us", locale: "en" };

function apiError(status: number): SpreeError {
  return new SpreeError(
    { error: { code: "error", message: "Store API error" } },
    status,
  );
}

describe("cachedGetProduct", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns the product and keeps it for the full TTL", async () => {
    productGet.mockResolvedValueOnce({ id: "prod_1", slug: "tee" });

    await expect(cachedGetProduct("tee", [], options, "dtc")).resolves.toEqual({
      id: "prod_1",
      slug: "tee",
    });
    expect(cacheLife).toHaveBeenLastCalledWith("tenMinutes");
  });

  it("returns null only for a real Store API 404, cached briefly", async () => {
    productGet.mockRejectedValueOnce(apiError(404));

    await expect(
      cachedGetProduct("gone", [], options, "dtc"),
    ).resolves.toBeNull();
    expect(cacheLife).toHaveBeenLastCalledWith("seconds");
  });

  it("throws on a server error instead of returning null", async () => {
    productGet.mockRejectedValueOnce(apiError(500));

    await expect(
      cachedGetProduct("broken", [], options, "dtc"),
    ).rejects.toThrow(SpreeError);
  });

  it("throws on a network failure instead of returning null", async () => {
    productGet.mockRejectedValueOnce(new TypeError("fetch failed"));

    await expect(cachedGetProduct("slow", [], options, "dtc")).rejects.toThrow(
      "fetch failed",
    );
  });
});
