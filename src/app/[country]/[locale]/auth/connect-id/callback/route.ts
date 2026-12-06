import { type NextRequest, NextResponse } from "next/server";
import { takeFlowCookies } from "@/lib/connect-id/flow-cookies";
import { safeEqual, sanitizeReturnTo } from "@/lib/connect-id/oauth";
import {
  accountPath,
  basePathFor,
  errorPath,
  type RouteParams,
  siteUrl,
} from "@/lib/connect-id/redirects";
import {
  finalizeConnectIdSession,
  loginWithConnectId,
} from "@/lib/connect-id/session";

/**
 * Connect ID returns here (through the proxy, from `/auth/connect-id/callback`)
 * with an authorization code that Spree's backend redeems for a session.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<RouteParams> },
): Promise<NextResponse> {
  const basePath = basePathFor(await params);
  const { searchParams, origin } = request.nextUrl;
  const flow = await takeFlowCookies();
  const code = searchParams.get("code");

  if (
    !code ||
    !flow.verifier ||
    !safeEqual(searchParams.get("state"), flow.state)
  ) {
    return NextResponse.redirect(siteUrl(errorPath(basePath), origin));
  }

  try {
    await finalizeConnectIdSession(
      await loginWithConnectId(code, flow.verifier),
    );
  } catch (error) {
    console.error("[connect-id] sign-in failed", error);
    return NextResponse.redirect(siteUrl(errorPath(basePath), origin));
  }

  const returnTo = sanitizeReturnTo(flow.returnTo) ?? accountPath(basePath);
  return NextResponse.redirect(siteUrl(returnTo, origin));
}
