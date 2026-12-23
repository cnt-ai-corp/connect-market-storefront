"use client";

import Link from "next/link";
import { useLocale } from "next-intl";
import { useEffect, useState } from "react";

/**
 * Shows the way back to a signed installment contract whose first payment is
 * still processing. Any failure shows nothing, and the cart or checkout page
 * keeps working as before.
 */
export function PendingInstallmentNotice({ cartId }: { cartId: string }) {
  const locale = useLocale();
  const enabled = locale === "ru";
  const [path, setPath] = useState<string | null>(null);

  useEffect(() => {
    setPath(null);
    if (!enabled) return;

    const controller = new AbortController();
    fetch(`/api/installments/pending?cart=${encodeURIComponent(cartId)}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) return;
        const body = (await response.json()) as { path?: unknown };
        const next = body.path;
        if (controller.signal.aborted) return;
        // Only a path on this site: a leading "/" that is not "//".
        if (
          typeof next === "string" &&
          next.startsWith("/") &&
          !next.startsWith("//")
        ) {
          setPath(next);
        }
      })
      .catch(() => {});

    return () => controller.abort();
  }, [cartId, enabled]);

  if (!enabled || path === null) return null;

  return (
    <div
      role="status"
      className="mb-6 rounded-xl border border-gray-200 bg-white p-4 text-sm text-gray-700"
    >
      <p>
        Договор рассрочки по этой корзине уже подписан. Завершите покупку по
        нему.
      </p>
      <Link
        href={path}
        className="mt-2 inline-block font-medium text-gray-900 underline"
      >
        Вернуться к договору
      </Link>
    </div>
  );
}
