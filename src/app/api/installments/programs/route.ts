import type { NextRequest } from "next/server";
import { listInstallmentPrograms } from "@/lib/data/installments";

const CART_ID_PATTERN = /^cart_[A-Za-z0-9]{1,64}$/;
const NO_STORE = { "Cache-Control": "private, no-store" };

/**
 * The installment programs of the cart, read by the browser on the checkout
 * page. The cart itself comes from the cookie; the address only names it. A
 * failed read answers 503 with no body, so the page can say so and keep the
 * other payment methods working.
 */
export async function GET(request: NextRequest): Promise<Response> {
  const cart = request.nextUrl.searchParams.get("cart");
  if (cart === null || !CART_ID_PATTERN.test(cart)) {
    return new Response(null, { status: 400, headers: NO_STORE });
  }

  const programs = await listInstallmentPrograms(cart);
  if (programs === null) {
    return new Response(null, { status: 503, headers: NO_STORE });
  }
  return Response.json({ programs }, { headers: NO_STORE });
}
