/**
 * Connect ID strings, kept apart from `messages/*.json` so this fork adds no
 * lines to upstream message bundles. Picked by the active next-intl locale.
 */
export interface ConnectIdMessages {
  signIn: string;
  create: string;
  error: string;
}

const MESSAGES: Record<string, ConnectIdMessages> = {
  en: {
    signIn: "Continue with Connect ID",
    create: "Create account with Connect ID",
    error: "Connect ID sign-in failed. Please try again.",
  },
  ru: {
    signIn: "Войти через Connect ID",
    create: "Создать аккаунт через Connect ID",
    error: "Не удалось войти через Connect ID. Попробуйте ещё раз.",
  },
  de: {
    signIn: "Weiter mit Connect ID",
    create: "Konto mit Connect ID erstellen",
    error:
      "Die Anmeldung mit Connect ID ist fehlgeschlagen. Bitte versuche es erneut.",
  },
  es: {
    signIn: "Continuar con Connect ID",
    create: "Crear cuenta con Connect ID",
    error: "No se pudo iniciar sesión con Connect ID. Inténtalo de nuevo.",
  },
  fr: {
    signIn: "Continuer avec Connect ID",
    create: "Créer un compte avec Connect ID",
    error: "La connexion avec Connect ID a échoué. Veuillez réessayer.",
  },
  pl: {
    signIn: "Kontynuuj z Connect ID",
    create: "Utwórz konto z Connect ID",
    error: "Logowanie przez Connect ID nie powiodło się. Spróbuj ponownie.",
  },
};

export function connectIdMessages(locale: string): ConnectIdMessages {
  const language = locale.toLowerCase().split("-")[0];
  return MESSAGES[language] ?? MESSAGES.en;
}
