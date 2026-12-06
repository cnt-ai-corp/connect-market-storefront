import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { consentQuery, decideConsent } from "../agent-consent";

vi.mock("@/lib/spree", () => ({
  getConfig: () => ({
    baseUrl: "https://api.example.test",
    publishableKey: "pk_test",
  }),
  withAuthRefresh: (fn: (options: { token?: string }) => Promise<unknown>) =>
    fn({ token: "customer-token" }),
}));

const QUERY = new URLSearchParams({
  client_id: "client_1",
  redirect_uri: "http://localhost:3118/callback",
  response_type: "code",
  state: "y",
  code_challenge: "challenge",
  code_challenge_method: "S256",
  resource: "https://market.example.test/api/v3/store",
  scope: "shop",
}).toString();

function mockFetchReturning(redirectUri: string) {
  const fetchMock = vi.fn(async () =>
    Response.json({ redirect_uri: redirectUri }),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("consentQuery", () => {
  it("keeps only the allowed keys and drops foo=bar", () => {
    const query = consentQuery(
      new URLSearchParams(`${QUERY}&foo=bar&code=secret`),
    );

    const keys = [...new URLSearchParams(query).keys()];
    expect(keys).not.toContain("foo");
    expect(keys).not.toContain("code");
    expect(keys).toContain("client_id");
    expect(keys).toContain("resource");
  });

  it("takes the first value of a repeated key", () => {
    const query = consentQuery({ state: ["first", "second"], scope: "shop" });

    expect(new URLSearchParams(query).get("state")).toBe("first");
    expect(new URLSearchParams(query).get("scope")).toBe("shop");
  });
});

describe("decideConsent", () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("rejects a redirect_uri with the javascript: scheme", async () => {
    mockFetchReturning("javascript:alert(1)");

    await expect(decideConsent(QUERY, true)).rejects.toThrow("Unsafe redirect");
  });

  it("rejects a loopback lookalike host", async () => {
    mockFetchReturning("http://localhost.evil.example/callback?code=x");

    await expect(decideConsent(QUERY, true)).rejects.toThrow("Unsafe redirect");
  });

  it("accepts http://localhost:3118/callback?code=x&state=y", async () => {
    const fetchMock = mockFetchReturning(
      "http://localhost:3118/callback?code=x&state=y",
    );

    await expect(decideConsent(QUERY, true)).resolves.toBe(
      "http://localhost:3118/callback?code=x&state=y",
    );
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/api/v3/store/connect/oauth/authorization?"),
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          "X-Spree-Api-Key": "pk_test",
          Authorization: "Bearer customer-token",
        }),
      }),
    );
  });

  it("sends DELETE when the buyer denies", async () => {
    const fetchMock = mockFetchReturning(
      "http://localhost:3118/callback?error=access_denied&state=y",
    );

    await decideConsent(QUERY, false);

    expect(fetchMock).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ method: "DELETE" }),
    );
  });
});
