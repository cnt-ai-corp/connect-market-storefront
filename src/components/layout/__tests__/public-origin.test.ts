import { describe, expect, it } from "vitest";
import { getPublicSpreeOrigin } from "../public-origin";

describe("getPublicSpreeOrigin", () => {
  it("returns the origin of an https API address", () => {
    expect(
      getPublicSpreeOrigin({
        SPREE_API_URL: "https://api.market.example.com/api/v3",
      }),
    ).toBe("https://api.market.example.com");
  });

  it("returns nothing for an internal http address", () => {
    expect(
      getPublicSpreeOrigin({ SPREE_API_URL: "http://web:3000" }),
    ).toBeUndefined();
  });

  it("prefers SPREE_IMAGES_URL over SPREE_API_URL", () => {
    expect(
      getPublicSpreeOrigin({
        SPREE_IMAGES_URL: "https://cdn.example.com/files",
        SPREE_API_URL: "https://api.example.com",
      }),
    ).toBe("https://cdn.example.com");
  });

  it("returns nothing for a malformed or empty value", () => {
    expect(
      getPublicSpreeOrigin({ SPREE_API_URL: "not a url" }),
    ).toBeUndefined();
    expect(getPublicSpreeOrigin({ SPREE_API_URL: "" })).toBeUndefined();
    expect(getPublicSpreeOrigin({ SPREE_API_URL: "   " })).toBeUndefined();
    expect(getPublicSpreeOrigin({})).toBeUndefined();
  });
});
