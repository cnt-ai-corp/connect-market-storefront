// @vitest-environment node
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const jar = vi.hoisted(() => new Map<string, string>());
const session = vi.hoisted(() => ({
  login: vi.fn(),
  finalize: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      jar.has(name) ? { name, value: jar.get(name) } : undefined,
    set: (name: string, value: string) => {
      if (value) jar.set(name, value);
      else jar.delete(name);
    },
  }),
}));
vi.mock("@/lib/connect-id/session", () => ({
  loginWithConnectId: session.login,
  finalizeConnectIdSession: session.finalize,
}));

import { GET as callback } from "./callback/route";
import { GET as start } from "./start/route";

const params = Promise.resolve({ country: "us", locale: "en" });

function get(path: string): NextRequest {
  return new NextRequest(`http://0.0.0.0:3001${path}`);
}

beforeEach(() => {
  jar.clear();
  vi.clearAllMocks();
  vi.stubEnv("CONNECT_ID_ISSUER", "https://login.example");
  vi.stubEnv("CONNECT_ID_CLIENT_ID", "client-1");
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://market.example");
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      Response.json({
        authorization_endpoint: "https://login.example/oauth/v2/authorize",
      }),
    ),
  );
});

describe("GET /auth/connect-id/start", () => {
  it("redirects to the provider with PKCE and remembers the flow", async () => {
    const response = await start(
      get("/us/en/auth/connect-id/start?return_to=%2Fus%2Fen%2Fcheckout"),
      { params },
    );
    const location = new URL(response.headers.get("location") ?? "");

    expect(`${location.origin}${location.pathname}`).toBe(
      "https://login.example/oauth/v2/authorize",
    );
    expect(location.searchParams.get("redirect_uri")).toBe(
      "https://market.example/auth/connect-id/callback",
    );
    expect(location.searchParams.get("state")).toBe(
      jar.get("_connect_id_state"),
    );
    expect(location.searchParams.get("prompt")).toBeNull();
    expect(jar.get("_connect_id_return_to")).toBe("/us/en/checkout");
  });

  it("drops an off-site return target and honours create mode", async () => {
    const response = await start(
      get("/us/en/auth/connect-id/start?return_to=//evil.example&mode=create"),
      { params },
    );
    const location = new URL(response.headers.get("location") ?? "");

    expect(location.searchParams.get("prompt")).toBe("create");
    expect(jar.get("_connect_id_return_to")).toBe("/us/en/account");
  });
});

describe("GET /auth/connect-id/callback", () => {
  beforeEach(() => {
    jar.set("_connect_id_state", "state-1");
    jar.set("_connect_id_verifier", "verifier-1");
    jar.set("_connect_id_return_to", "/us/en/checkout");
  });

  it("signs in and returns to the saved page", async () => {
    session.login.mockResolvedValue({ token: "t", refresh_token: "r" });
    const response = await callback(
      get("/us/en/auth/connect-id/callback?code=c-1&state=state-1"),
      { params },
    );

    expect(session.login).toHaveBeenCalledWith("c-1", "verifier-1");
    expect(session.finalize).toHaveBeenCalledWith({
      token: "t",
      refresh_token: "r",
    });
    expect(response.headers.get("location")).toBe(
      "https://market.example/us/en/checkout",
    );
    expect(jar.size).toBe(0);
  });

  it("rejects a mismatched state without calling Spree", async () => {
    const response = await callback(
      get("/us/en/auth/connect-id/callback?code=c-1&state=forged"),
      { params },
    );

    expect(session.login).not.toHaveBeenCalled();
    expect(response.headers.get("location")).toBe(
      "https://market.example/us/en/account?error=connect_id",
    );
    expect(jar.size).toBe(0);
  });

  it("reports a failed exchange", async () => {
    session.login.mockRejectedValue(new Error("401"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await callback(
      get("/us/en/auth/connect-id/callback?code=c-1&state=state-1"),
      { params },
    );

    expect(response.headers.get("location")).toBe(
      "https://market.example/us/en/account?error=connect_id",
    );
  });
});
