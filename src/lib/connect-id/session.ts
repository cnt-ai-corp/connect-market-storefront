import type { AuthTokens } from "@spree/sdk";
import { revalidateTag } from "next/cache";
import {
  clearCartCookies,
  getCartId,
  getCartToken,
  getClient,
  setAccessToken,
  setRefreshToken,
} from "@/lib/spree";

type AuthResult = Pick<AuthTokens, "token" | "refresh_token">;

/**
 * Trade the provider's authorization code for a Spree session. Spree's
 * backend redeems the code with the client secret, so provider tokens never
 * reach the storefront or the browser.
 */
export async function loginWithConnectId(
  code: string,
  codeVerifier: string,
): Promise<AuthTokens> {
  return getClient().auth.login({
    provider: "zitadel",
    code,
    code_verifier: codeVerifier,
  });
}

/**
 * Mirrors `finalizeAuth` in `src/lib/data/customer.ts`, which is not
 * exported: store the tokens, attach the guest cart, expire customer caches.
 */
export async function finalizeConnectIdSession({
  token,
  refresh_token,
}: AuthResult): Promise<void> {
  await setAccessToken(token);
  await setRefreshToken(refresh_token);

  const cartToken = await getCartToken();
  const cartId = await getCartId();
  if (cartToken && cartId) {
    try {
      await getClient().carts.associate(cartId, {
        token,
        spreeToken: cartToken,
      });
    } catch {
      await clearCartCookies();
    }
  }

  revalidateTag("customer", { expire: 0 });
  revalidateTag("cart", { expire: 0 });
}
