import { SpreeError } from "@spree/sdk";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { listConnectedApps, revokeConnectedApp } from "../connected-apps";

vi.mock("@/lib/spree", () => ({
  getConfig: () => ({
    baseUrl: "https://api.example.test",
    publishableKey: "pk_test",
  }),
  withAuthRefresh: (fn: (options: { token?: string }) => Promise<unknown>) =>
    fn({ token: "customer-token" }),
}));

const APP_ID = "oauthapp_86Rf07xd4z";
const LIST_URL = "https://api.example.test/api/v3/store/connect/agent_apps";

const APP = {
  id: APP_ID,
  name: "Claude (buyers)",
  scopes: ["shop"],
  connected_at: "2026-12-07T10:00:00Z",
  last_used_at: null,
};

describe("listConnectedApps", () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("sends the key and the session token, and returns the apps", async () => {
    const fetchMock = vi.fn(async () => Response.json({ data: [APP] }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await listConnectedApps();

    expect(result.data).toEqual([APP]);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe(LIST_URL);
    expect(init.method).toBe("GET");
    expect(init.headers).toMatchObject({
      "X-Spree-Api-Key": "pk_test",
      Authorization: "Bearer customer-token",
    });
  });

  it("surfaces a 401 as an error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json(
          { error: { code: "unauthorized", message: "Not signed in" } },
          { status: 401 },
        ),
      ),
    );

    const failure = listConnectedApps();
    await expect(failure).rejects.toBeInstanceOf(SpreeError);
    await expect(failure).rejects.toMatchObject({ status: 401 });
  });
});

describe("revokeConnectedApp", () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("sends DELETE to the app's URL with both headers", async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(revokeConnectedApp(APP_ID)).resolves.toBeUndefined();

    const [url, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe(`${LIST_URL}/${APP_ID}`);
    expect(init.method).toBe("DELETE");
    expect(init.headers).toMatchObject({
      "X-Spree-Api-Key": "pk_test",
      Authorization: "Bearer customer-token",
    });
  });

  it.each(["", "oauthapp_", "oauthapp_../x", "oauthapp_a?b", "app_86Rf07xd4z"])(
    "refuses the id %j without calling fetch",
    async (id) => {
      const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
      vi.stubGlobal("fetch", fetchMock);

      await expect(revokeConnectedApp(id)).rejects.toThrow("Invalid");
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it("surfaces a 404 as an error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json(
          { error: { code: "not_found", message: "Not found" } },
          { status: 404 },
        ),
      ),
    );

    const failure = revokeConnectedApp(APP_ID);
    await expect(failure).rejects.toBeInstanceOf(SpreeError);
    await expect(failure).rejects.toMatchObject({
      status: 404,
      code: "not_found",
    });
  });
});
