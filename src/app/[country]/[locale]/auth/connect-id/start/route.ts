import { type NextRequest, NextResponse } from "next/server";
import {
  getAuthorizationEndpoint,
  getConnectIdConfig,
} from "@/lib/connect-id/config";
import { setFlowCookies } from "@/lib/connect-id/flow-cookies";
import {
  buildAuthorizeUrl,
  codeChallengeFor,
  randomToken,
  sanitizeReturnTo,
} from "@/lib/connect-id/oauth";
import {
  accountPath,
  basePathFor,
  errorPath,
  type RouteParams,
  siteUrl,
} from "@/lib/connect-id/redirects";

/**
 * Begin Connect ID sign-in. The proxy sends `/auth/connect-id/start` here with
 * the visitor's country and language prefixed.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<RouteParams> },
): Promise<NextResponse> {
  const basePath = basePathFor(await params);
  const { searchParams, origin } = request.nextUrl;

  try {
    const config = getConnectIdConfig();
    const authorizationEndpoint = await getAuthorizationEndpoint(config.issuer);
    const state = randomToken();
    const verifier = randomToken();

    await setFlowCookies({
      state,
      verifier,
      returnTo:
        sanitizeReturnTo(searchParams.get("return_to")) ??
        accountPath(basePath),
    });

    return NextResponse.redirect(
      buildAuthorizeUrl({
        authorizationEndpoint,
        clientId: config.clientId,
        redirectUri: config.redirectUri,
        state,
        codeChallenge: codeChallengeFor(verifier),
        create: searchParams.get("mode") === "create",
      }),
    );
  } catch (error) {
    console.error("[connect-id] could not start sign-in", error);
    return NextResponse.redirect(siteUrl(errorPath(basePath), origin));
  }
}
