"use client";

import * as Sentry from "@sentry/nextjs";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import {
  DEFAULT_LOCALE,
  resolveSupportedLocale,
  type SupportedLocale,
} from "@/i18n/locales";
import { getDefaultLocale } from "@/lib/store";

// This page replaces the whole document, so no translation provider exists here.
const TEXT: Record<
  SupportedLocale,
  { title: string; description: string; retry: string }
> = {
  de: {
    title: "Etwas ist schiefgelaufen",
    description:
      "Ein unerwarteter Fehler ist aufgetreten. Bitte versuchen Sie es erneut.",
    retry: "Erneut versuchen",
  },
  en: {
    title: "Something went wrong",
    description: "An unexpected error occurred. Please try again.",
    retry: "Try again",
  },
  es: {
    title: "Algo ha salido mal",
    description: "Se ha producido un error inesperado. Inténtelo de nuevo.",
    retry: "Intentar de nuevo",
  },
  fr: {
    title: "Une erreur s’est produite",
    description: "Une erreur inattendue s’est produite. Veuillez réessayer.",
    retry: "Réessayer",
  },
  pl: {
    title: "Coś poszło nie tak",
    description: "Wystąpił nieoczekiwany błąd. Spróbuj ponownie.",
    retry: "Spróbuj ponownie",
  },
  ru: {
    title: "Что-то пошло не так",
    description: "Произошла непредвиденная ошибка. Попробуйте ещё раз.",
    retry: "Попробовать снова",
  },
};

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const pathname = usePathname();
  const locale =
    resolveSupportedLocale(pathname?.split("/")[2]) ??
    resolveSupportedLocale(getDefaultLocale()) ??
    DEFAULT_LOCALE;
  const text = TEXT[locale];

  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <html lang={locale}>
      <body className="flex min-h-screen items-center justify-center bg-white text-center">
        <div>
          <h1 className="mb-4 text-2xl font-bold">{text.title}</h1>
          <p className="mb-6 text-gray-600">{text.description}</p>
          <Button onClick={reset}>{text.retry}</Button>
        </div>
      </body>
    </html>
  );
}
