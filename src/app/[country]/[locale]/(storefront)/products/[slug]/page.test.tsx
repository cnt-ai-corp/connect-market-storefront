import { beforeEach, describe, expect, it, vi } from "vitest";

const { getCachedProduct, notFound } = vi.hoisted(() => ({
  getCachedProduct: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
}));

vi.mock("next/navigation", () => ({ notFound }));
vi.mock("@/lib/data/cached", () => ({
  getCachedProduct,
  MARKETPLACE_PRODUCT_PAGE_EXPAND: [],
  PRODUCT_PAGE_EXPAND: [],
}));
vi.mock("@/lib/spree", () => ({ isMarketplaceEnabled: () => false }));
vi.mock("@/lib/store", () => ({ getStoreUrl: () => undefined }));
vi.mock("@/lib/seo", () => ({
  buildBreadcrumbJsonLd: vi.fn(),
  buildCanonicalUrl: vi.fn(),
  buildProductJsonLd: vi.fn(),
}));
vi.mock("@/lib/metadata/product", () => ({ generateProductMetadata: vi.fn() }));
vi.mock("@/components/navigation/Breadcrumbs", () => ({
  Breadcrumbs: () => null,
}));
vi.mock("@/components/seo/JsonLd", () => ({ JsonLd: () => null }));
vi.mock("./ProductDetails", () => ({ ProductDetails: () => null }));

import ProductPage from "./page";

const props = {
  params: Promise.resolve({ country: "us", locale: "en", slug: "tee" }),
  searchParams: Promise.resolve({}),
};

describe("ProductPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders the not-found page when the product is missing", async () => {
    getCachedProduct.mockResolvedValueOnce(null);

    await expect(ProductPage(props)).rejects.toThrow("NEXT_NOT_FOUND");
    expect(notFound).toHaveBeenCalledOnce();
  });

  it("lets a failed fetch reach the error page instead of not-found", async () => {
    getCachedProduct.mockRejectedValueOnce(new TypeError("fetch failed"));

    await expect(ProductPage(props)).rejects.toThrow("fetch failed");
    expect(notFound).not.toHaveBeenCalled();
  });
});
