import { beforeEach, describe, expect, it, vi } from "vitest";

const { getCachedProduct, getCachedCategory, cachedGetCategory } = vi.hoisted(
  () => ({
    getCachedProduct: vi.fn(),
    getCachedCategory: vi.fn(),
    cachedGetCategory: vi.fn(),
  }),
);

vi.mock("@/lib/data/cached", () => ({
  getCachedProduct,
  getCachedCategory,
  PRODUCT_METADATA_EXPAND: [],
  CATEGORY_PAGE_EXPAND: [],
}));
vi.mock("@/lib/data/products", () => ({ cachedGetProduct: vi.fn() }));
vi.mock("@/lib/data/categories", () => ({ cachedGetCategory }));
vi.mock("@/lib/spree", () => ({ DEFAULT_SURFACE: "dtc" }));
vi.mock("@/lib/store", () => ({ getStoreUrl: () => undefined }));

import { generateCategoryMetadata } from "@/lib/metadata/category";
import { generateProductMetadata } from "@/lib/metadata/product";

const productParams = { country: "ru", locale: "ru", slug: "tee" };
const categoryParams = { country: "ru", locale: "ru", permalink: ["shirts"] };

describe("product metadata when the lookup fails", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("titles a missing product as not found", async () => {
    getCachedProduct.mockResolvedValueOnce(null);

    const metadata = await generateProductMetadata(productParams);
    expect(metadata.title).toBe("Товар не найден");
  });

  it("sets no title when the lookup fails", async () => {
    getCachedProduct.mockRejectedValueOnce(new TypeError("fetch failed"));

    const metadata = await generateProductMetadata(productParams);
    expect(metadata).toEqual({});
    expect(JSON.stringify(metadata)).not.toContain("не найден");
  });
});

describe("category metadata when the lookup fails", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("titles a missing category as not found", async () => {
    getCachedCategory.mockResolvedValueOnce(null);

    const metadata = await generateCategoryMetadata(categoryParams);
    expect(metadata.title).toBe("Категория не найдена");
  });

  it("sets no title when the lookup fails", async () => {
    getCachedCategory.mockRejectedValueOnce(new TypeError("fetch failed"));

    const metadata = await generateCategoryMetadata(categoryParams);
    expect(metadata).toEqual({});
    expect(JSON.stringify(metadata)).not.toContain("не найден");
  });
});
