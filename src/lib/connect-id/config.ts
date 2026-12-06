import { getStoreUrl } from "@/lib/store";
import { CALLBACK_PATH } from "./oauth";

export interface ConnectIdConfig {
  issuer: string;
  clientId: string;
  siteUrl: string;
  redirectUri: string;
}

/** Read the Connect ID settings, or throw when the server is not configured. */
export function getConnectIdConfig(): ConnectIdConfig {
  const issuer = process.env.CONNECT_ID_ISSUER?.replace(/\/+$/, "");
  const clientId = process.env.CONNECT_ID_CLIENT_ID;
  const siteUrl = getStoreUrl()?.replace(/\/+$/, "");
  if (!issuer || !clientId || !siteUrl) {
    throw new Error(
      "Connect ID is not configured: set CONNECT_ID_ISSUER, CONNECT_ID_CLIENT_ID and NEXT_PUBLIC_SITE_URL",
    );
  }
  return {
    issuer,
    clientId,
    siteUrl,
    redirectUri: `${siteUrl}${CALLBACK_PATH}`,
  };
}

const DISCOVERY_TTL_MS = 60 * 60 * 1000;
let discovery: { issuer: string; endpoint: string; expiresAt: number } | null =
  null;

/** The provider's authorize endpoint, read from its OpenID discovery document. */
export async function getAuthorizationEndpoint(
  issuer: string,
): Promise<string> {
  if (
    discovery &&
    discovery.issuer === issuer &&
    discovery.expiresAt > Date.now()
  ) {
    return discovery.endpoint;
  }

  const response = await fetch(`${issuer}/.well-known/openid-configuration`, {
    cache: "no-store",
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) {
    throw new Error(`Connect ID discovery failed with ${response.status}`);
  }
  const { authorization_endpoint: endpoint } = (await response.json()) as {
    authorization_endpoint?: unknown;
  };
  if (typeof endpoint !== "string" || !/^https?:\/\//.test(endpoint)) {
    throw new Error("Connect ID discovery returned no authorization endpoint");
  }

  discovery = { issuer, endpoint, expiresAt: Date.now() + DISCOVERY_TTL_MS };
  return endpoint;
}
