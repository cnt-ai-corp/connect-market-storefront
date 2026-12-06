import Link from "next/link";
import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import {
  type ConsentRequest,
  consentQuery,
  getConsent,
} from "@/lib/connect-market/agent-consent";
import { ConsentForm } from "./ConsentForm";

interface AgentAuthorizePageProps {
  params: Promise<{ country: string; locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function AgentAuthorizePage({
  params,
  searchParams,
}: AgentAuthorizePageProps) {
  await connection();
  const [{ country, locale }, rawSearch] = await Promise.all([
    params,
    searchParams,
  ]);
  const t = await getTranslations({
    locale: locale as Locale,
    namespace: "agentConsent",
  });
  const query = consentQuery(rawSearch);

  let request: ConsentRequest | null = null;
  const hasRequiredParams = Boolean(
    rawSearch.client_id && rawSearch.redirect_uri,
  );
  if (hasRequiredParams) {
    try {
      request = await getConsent(query);
    } catch {
      request = null;
    }
  }

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900 mb-6">{t("title")}</h1>

      {request ? (
        <ConsentForm query={query} request={request} />
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 p-6 space-y-4">
          <p className="text-gray-700">{t("error")}</p>
          <Link
            href={`/${country}/${locale}/account`}
            className="text-sm font-medium text-gray-900 underline"
          >
            {t("backToAccount")}
          </Link>
        </div>
      )}
    </div>
  );
}
