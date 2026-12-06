import { cookies } from "next/headers";

const STATE_COOKIE = "_connect_id_state";
const VERIFIER_COOKIE = "_connect_id_verifier";
const RETURN_TO_COOKIE = "_connect_id_return_to";
const FLOW_MAX_AGE = 10 * 60;

export interface ConnectIdFlow {
  state: string;
  verifier: string;
  returnTo: string;
}

export async function setFlowCookies(flow: ConnectIdFlow): Promise<void> {
  const cookieStore = await cookies();
  const options = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: FLOW_MAX_AGE,
  };
  cookieStore.set(STATE_COOKIE, flow.state, options);
  cookieStore.set(VERIFIER_COOKIE, flow.verifier, options);
  cookieStore.set(RETURN_TO_COOKIE, flow.returnTo, options);
}

/** Read the pending sign-in and clear it, so a callback can be used only once. */
export async function takeFlowCookies(): Promise<Partial<ConnectIdFlow>> {
  const cookieStore = await cookies();
  const flow = {
    state: cookieStore.get(STATE_COOKIE)?.value,
    verifier: cookieStore.get(VERIFIER_COOKIE)?.value,
    returnTo: cookieStore.get(RETURN_TO_COOKIE)?.value,
  };
  for (const name of [STATE_COOKIE, VERIFIER_COOKIE, RETURN_TO_COOKIE]) {
    cookieStore.set(name, "", { maxAge: 0, path: "/" });
  }
  return flow;
}
