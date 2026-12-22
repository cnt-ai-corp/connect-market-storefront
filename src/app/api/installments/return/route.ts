import type { NextRequest } from "next/server";
import {
  decodeInstallmentReturn,
  INSTALLMENT_RETURN_COOKIE,
  installmentReturnPath,
} from "@/lib/connect-market/installments";

/**
 * Where the installments page sends the buyer back. The return address is the
 * same for every purchase, so the cookie names the cart and the session. A
 * missing or damaged cookie sends the buyer to the home page. The Location is
 * relative, so the redirect stays on this site.
 */
export function GET(request: NextRequest): Response {
  const stored = decodeInstallmentReturn(
    request.cookies.get(INSTALLMENT_RETURN_COOKIE)?.value,
  );
  const location = stored ? installmentReturnPath(stored) : "/";
  return new Response(null, { status: 303, headers: { Location: location } });
}
