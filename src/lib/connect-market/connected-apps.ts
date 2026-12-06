import { type RequestOptions, SpreeError } from "@spree/sdk";
import { getConfig, withAuthRefresh } from "@/lib/spree";

export interface ConnectedApp {
  id: string;
  name: string;
  scopes: string[];
  connected_at: string | null;
  last_used_at: string | null;
}

export interface ConnectedAppList {
  data: ConnectedApp[];
}

const APP_ID_PATTERN = /^oauthapp_[A-Za-z0-9]+$/;
const LIST_PATH = "/api/v3/store/connect/agent_apps";

async function send(
  path: string,
  method: "GET" | "DELETE",
  options: RequestOptions,
): Promise<Response> {
  const { baseUrl, publishableKey } = getConfig();
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    cache: "no-store",
    headers: {
      Accept: "application/json",
      "X-Spree-Api-Key": publishableKey,
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
    },
  });

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as {
      error?: { code?: string; message?: string };
    } | null;
    throw new SpreeError(
      {
        error: {
          code: body?.error?.code ?? "connected_apps_failed",
          message: body?.error?.message ?? "Request failed",
        },
      },
      response.status,
    );
  }

  return response;
}

export async function listConnectedApps(): Promise<ConnectedAppList> {
  return withAuthRefresh(async (options) => {
    const response = await send(LIST_PATH, "GET", options);
    return (await response.json()) as ConnectedAppList;
  });
}

export async function revokeConnectedApp(id: string): Promise<void> {
  if (!APP_ID_PATTERN.test(id)) {
    throw new Error("Invalid connected app id.");
  }
  await withAuthRefresh((options) =>
    send(`${LIST_PATH}/${id}`, "DELETE", options),
  );
}
