import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  buildAuthorizeUrl,
  codeChallengeFor,
  randomToken,
  safeEqual,
  sanitizeReturnTo,
} from "../oauth";

describe("sanitizeReturnTo", () => {
  it("keeps same-origin relative paths with their query", () => {
    expect(sanitizeReturnTo("/us/en/account")).toBe("/us/en/account");
    expect(sanitizeReturnTo("/us/en/checkout/cart_1?step=address")).toBe(
      "/us/en/checkout/cart_1?step=address",
    );
  });

  it.each([
    null,
    undefined,
    "",
    "us/en/account",
    "https://evil.example/",
    "//evil.example",
    "/\\evil.example",
    "/%2F%2Fevil.example",
    "javascript:alert(1)",
  ])("rejects %s", (value) => {
    expect(sanitizeReturnTo(value)).toBeNull();
  });
});

describe("safeEqual", () => {
  it("matches identical values only", () => {
    expect(safeEqual("abc", "abc")).toBe(true);
    expect(safeEqual("abc", "abd")).toBe(false);
    expect(safeEqual("abc", "abcd")).toBe(false);
  });

  it("fails when either side is missing", () => {
    expect(safeEqual(null, "abc")).toBe(false);
    expect(safeEqual("abc", undefined)).toBe(false);
    expect(safeEqual("", "")).toBe(false);
  });
});

describe("PKCE", () => {
  it("makes distinct URL-safe tokens", () => {
    const a = randomToken();
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(randomToken()).not.toBe(a);
  });

  it("derives the S256 challenge", () => {
    // RFC 7636 appendix B
    expect(
      codeChallengeFor("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"),
    ).toBe("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
    expect(codeChallengeFor("x")).toBe(
      createHash("sha256").update("x").digest("base64url"),
    );
  });
});

describe("buildAuthorizeUrl", () => {
  const params = {
    authorizationEndpoint: "https://login.example/oauth/v2/authorize",
    clientId: "client-1",
    redirectUri: "https://market.example/auth/connect-id/callback",
    state: "state-1",
    codeChallenge: "challenge-1",
  };

  it("asks for a PKCE authorization code", () => {
    const url = new URL(buildAuthorizeUrl(params));
    expect(`${url.origin}${url.pathname}`).toBe(params.authorizationEndpoint);
    expect(Object.fromEntries(url.searchParams)).toEqual({
      client_id: "client-1",
      response_type: "code",
      scope: "openid email profile",
      redirect_uri: "https://market.example/auth/connect-id/callback",
      state: "state-1",
      code_challenge: "challenge-1",
      code_challenge_method: "S256",
    });
  });

  it("asks the provider to show sign-up in create mode", () => {
    const url = new URL(buildAuthorizeUrl({ ...params, create: true }));
    expect(url.searchParams.get("prompt")).toBe("create");
  });
});
