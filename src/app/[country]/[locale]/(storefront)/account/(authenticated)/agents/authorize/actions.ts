"use server";

import { redirect } from "next/navigation";
import {
  consentQuery,
  decideConsent,
} from "@/lib/connect-market/agent-consent";

// The query comes from the browser, so it is filtered again before the API call.
export async function decide(
  query: string,
  allow: boolean,
): Promise<{ failed: true } | undefined> {
  let redirectUri: string;
  try {
    redirectUri = await decideConsent(
      consentQuery(new URLSearchParams(query)),
      allow,
    );
  } catch {
    return { failed: true };
  }
  redirect(redirectUri);
}
