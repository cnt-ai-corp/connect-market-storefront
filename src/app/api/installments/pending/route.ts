import type { NextRequest } from "next/server";
import {
  decodeInstallmentReturn,
  INSTALLMENT_RETURN_COOKIE,
  installmentReturnPath,
} from "@/lib/connect-market/installments";
import { getCheckoutPaymentSession } from "@/lib/data/payment";

const CART_ID_PATTERN = /^cart_[A-Za-z0-9]{1,64}$/;
const NO_STORE = { "Cache-Control": "private, no-store" };

/**
 * The way back to a signed installment contract while its first payment is
 * still processing. The cookie names the cart and the session; the address
 * only names the cart. Any other state answers no path, so the page shows
 * nothing extra.
 */
export async function GET(request: NextRequest): Promise<Response> {
  const cart = request.nextUrl.searchParams.get("cart");
  if (cart === null || !CART_ID_PATTERN.test(cart)) {
    return new Response(null, { status: 400, headers: NO_STORE });
  }

  const stored = decodeInstallmentReturn(
    request.cookies.get(INSTALLMENT_RETURN_COOKIE)?.value,
  );
  if (!stored || stored.cartId !== cart) {
    return Response.json({ path: null }, { headers: NO_STORE });
  }

  const result = await getCheckoutPaymentSession(
    stored.cartId,
    stored.sessionId,
  );
  if (!result.success) {
    return new Response(null, { status: 503, headers: NO_STORE });
  }

  const path =
    result.session.status === "processing"
      ? installmentReturnPath(stored)
      : null;
  return Response.json({ path }, { headers: NO_STORE });
}
