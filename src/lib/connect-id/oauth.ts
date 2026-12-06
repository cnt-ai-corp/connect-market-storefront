import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { resolveLocalPath } from "@/lib/utils/path";

export const CONNECT_ID_SCOPE = "openid email profile";
export const CALLBACK_PATH = "/auth/connect-id/callback";

/** A URL-safe random string: used for both `state` and the PKCE verifier. */
export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

/** The PKCE S256 challenge for a verifier (RFC 7636). */
export function codeChallengeFor(verifier: string): string {
  return createHash("sha256").update(verifier).digest("base64url");
}

/** Compare two secrets in constant time; any missing value fails. */
export function safeEqual(
  a: string | null | undefined,
  b: string | null | undefined,
): boolean {
  if (!a || !b) return false;
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

/** A same-origin relative path to return to after sign-in, or null. */
export function sanitizeReturnTo(
  value: string | null | undefined,
): string | null {
  return resolveLocalPath(value);
}

export interface AuthorizeUrlParams {
  authorizationEndpoint: string;
  clientId: string;
  redirectUri: string;
  state: string;
  codeChallenge: string;
  create?: boolean;
}

export function buildAuthorizeUrl({
  authorizationEndpoint,
  clientId,
  redirectUri,
  state,
  codeChallenge,
  create = false,
}: AuthorizeUrlParams): string {
  const url = new URL(authorizationEndpoint);
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", CONNECT_ID_SCOPE);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("state", state);
  url.searchParams.set("code_challenge", codeChallenge);
  url.searchParams.set("code_challenge_method", "S256");
  if (create) url.searchParams.set("prompt", "create");
  return url.toString();
}
