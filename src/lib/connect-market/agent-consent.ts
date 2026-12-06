import { type RequestOptions, SpreeError } from "@spree/sdk";
import { getConfig, withAuthRefresh } from "@/lib/spree";

export interface ConsentRequest {
  client_name: string;
  scopes: string[];
  redirect_host: string;
  resource: string;
}

const ALLOWED = [
  "client_id",
  "redirect_uri",
  "response_type",
  "state",
  "scope",
  "code_challenge",
  "code_challenge_method",
  "resource",
] as const;

const DANGEROUS_SCHEMES = new Set([
  "javascript:",
  "data:",
  "vbscript:",
  "file:",
  "blob:",
]);

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1"]);

// Keeps only the parameters the API reads, and the first value of each.
export function consentQuery(
  input: URLSearchParams | Record<string, string | string[] | undefined>,
): string {
  const source = new URLSearchParams();
  if (input instanceof URLSearchParams) {
    for (const key of ALLOWED) {
      const value = input.get(key);
      if (value !== null) source.set(key, value);
    }
  } else {
    for (const key of ALLOWED) {
      const raw = input[key];
      const value = Array.isArray(raw) ? raw[0] : raw;
      if (value !== undefined) source.set(key, value);
    }
  }
  return source.toString();
}

async function consentRequest<T>(
  query: string,
  method: "GET" | "POST" | "DELETE",
  options: RequestOptions,
): Promise<T> {
  const { baseUrl, publishableKey } = getConfig();
  const response = await fetch(
    `${baseUrl}/api/v3/store/connect/oauth/authorization?${query}`,
    {
      method,
      cache: "no-store",
      headers: {
        Accept: "application/json",
        "X-Spree-Api-Key": publishableKey,
        ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
      },
    },
  );

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as {
      error?: { code?: string; message?: string };
    } | null;
    throw new SpreeError(
      {
        error: {
          code: body?.error?.code ?? "consent_failed",
          message: body?.error?.message ?? "Request failed",
        },
      },
      response.status,
    );
  }

  return (await response.json()) as T;
}

function parseUrl(value: string): URL | null {
  try {
    return new URL(value);
  } catch {
    return null;
  }
}

// The API already checks the redirect URI. This repeats the check so a
// response that is not what we expect never sends the browser anywhere.
// The error never includes the URI, because it carries the code.
function assertSafeRedirect(
  target: unknown,
  original: string,
): asserts target is string {
  const failure = new Error(
    "Unsafe redirect returned for the consent request.",
  );
  if (typeof target !== "string") throw failure;

  const sent = parseUrl(target);
  const origin = parseUrl(original);
  if (!sent || !origin) throw failure;
  if (sent.protocol !== origin.protocol || sent.hostname !== origin.hostname) {
    throw failure;
  }
  if (DANGEROUS_SCHEMES.has(sent.protocol)) throw failure;
  if (sent.protocol === "http:" && !LOOPBACK_HOSTS.has(sent.hostname)) {
    throw failure;
  }
}

export async function getConsent(query: string): Promise<ConsentRequest> {
  return withAuthRefresh((options) =>
    consentRequest<ConsentRequest>(query, "GET", options),
  );
}

export async function decideConsent(
  query: string,
  allow: boolean,
): Promise<string> {
  const original = new URLSearchParams(query).get("redirect_uri") ?? "";
  const body = await withAuthRefresh((options) =>
    consentRequest<{ redirect_uri?: unknown }>(
      query,
      allow ? "POST" : "DELETE",
      options,
    ),
  );

  assertSafeRedirect(body.redirect_uri, original);
  return body.redirect_uri;
}
