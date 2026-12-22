"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { startTransition } from "react";
import { Button } from "@/components/ui/button";

interface StorefrontErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

/**
 * Shown when a storefront page cannot reach the Store API. The error message
 * is not rendered: it can name internal addresses.
 */
export default function StorefrontError({
  reset,
}: StorefrontErrorProps): React.JSX.Element {
  const t = useTranslations("storefrontError");
  const router = useRouter();

  function retry() {
    startTransition(() => {
      router.refresh();
      reset();
    });
  }

  return (
    <div className="container mx-auto px-4 sm:px-6 lg:px-8 py-24 text-center">
      <h1 className="mt-2 text-3xl font-bold text-gray-900 sm:text-4xl">
        {t("title")}
      </h1>
      <p className="mt-4 text-gray-600">{t("description")}</p>
      <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
        <Button onClick={retry}>{t("retry")}</Button>
      </div>
    </div>
  );
}
