import { createTranslator } from "next-intl";
import { DEFAULT_LOCALE, resolveRenderableLocale } from "@/i18n/locales";
import de from "../../../messages/de.json";
import en from "../../../messages/en.json";
import es from "../../../messages/es.json";
import fr from "../../../messages/fr.json";
import pl from "../../../messages/pl.json";
import ru from "../../../messages/ru.json";

// Imported statically because email templates render synchronously.
const MESSAGES = { de, en, es, fr, pl, ru };

/**
 * The language of an email and its `emails` messages. `locale` comes from the
 * webhook payload, so it may be missing or regional (`ru-RU`).
 */
export function emailTranslations(locale: string | null | undefined) {
  const resolved =
    resolveRenderableLocale(locale ?? undefined) ?? DEFAULT_LOCALE;
  return {
    locale: resolved,
    t: createTranslator({
      locale: resolved,
      messages: MESSAGES[resolved] as IntlMessages,
      namespace: "emails",
    }),
  };
}
