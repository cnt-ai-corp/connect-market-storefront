import { getTranslations } from "next-intl/server";
import { DEFAULT_LOCALE, resolveSupportedLocale } from "@/i18n/locales";
import { getLocaleOptions } from "@/lib/spree";
import { getDefaultLocale } from "@/lib/store";

/**
 * A message of the `actionErrors` namespace in the buyer's language. Server
 * actions have no route segment, so the language comes from the locale cookie.
 */
export async function actionError(key: ActionErrorKey): Promise<string> {
  let locale: string | undefined;
  try {
    locale = (await getLocaleOptions()).locale;
  } catch {
    // No request context; the default language applies.
  }
  const t = await getTranslations({
    locale:
      resolveSupportedLocale(locale ?? getDefaultLocale()) ?? DEFAULT_LOCALE,
    namespace: "actionErrors",
  });
  return t(key);
}

export type ActionErrorKey = keyof IntlMessages["actionErrors"];

/**
 * The thrown error's own message. A 5xx gets the shared "server did not answer"
 * text, since its English text means nothing to a buyer and must not read as a
 * refusal. A `TypeError` is a network or programming failure and gets the
 * translated fallback for its action.
 */
export async function errorText(
  error: unknown,
  fallbackKey: ActionErrorKey,
): Promise<string> {
  const status = (error as { status?: unknown } | null)?.status;
  if (typeof status === "number" && status >= 500) {
    return actionError("serverUnavailable");
  }
  return error instanceof Error && !(error instanceof TypeError)
    ? error.message
    : actionError(fallbackKey);
}

/**
 * Wraps a server action in a try/catch that returns a standardized
 * { success: true, ...data } | { success: false, error: string } result.
 */
export async function actionResult<T extends Record<string, unknown>>(
  fn: () => Promise<T>,
  fallbackKey: ActionErrorKey,
): Promise<({ success: true } & T) | { success: false; error: string }> {
  try {
    const result = await fn();
    return { success: true, ...result };
  } catch (error) {
    return { success: false, error: await errorText(error, fallbackKey) };
  }
}

/**
 * Wraps a server action in a try/catch that returns a fallback value on error.
 */
export async function withFallback<T>(
  fn: () => Promise<T>,
  fallback: T,
): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    console.error(error);
    return fallback;
  }
}
