import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import { listConnectedApps } from "@/lib/connect-market/connected-apps";
import { type ConnectedAppRow, ConnectedAppsList } from "./ConnectedAppsList";

interface ConnectedAppsPageProps {
  params: Promise<{ country: string; locale: string }>;
}

export default async function ConnectedAppsPage({
  params,
}: ConnectedAppsPageProps) {
  await connection();
  const { locale } = await params;
  const t = await getTranslations({
    locale: locale as Locale,
    namespace: "connectedApps",
  });

  // UTC keeps the server and the browser showing the same text.
  const dateFormat = new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeZone: "UTC",
  });
  const formatDate = (value: string | null) =>
    value ? dateFormat.format(new Date(value)) : "—";

  let rows: ConnectedAppRow[] | null = null;
  try {
    const { data } = await listConnectedApps();
    rows = data.map((app) => ({
      id: app.id,
      name: app.name,
      connected: formatDate(app.connected_at),
      lastUsed: app.last_used_at
        ? formatDate(app.last_used_at)
        : t("notUsedYet"),
    }));
  } catch {
    rows = null;
  }

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900 mb-2">{t("title")}</h1>
      <p className="text-gray-600 mb-6">{t("description")}</p>

      {rows === null ? (
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <p className="text-gray-700">{t("loadError")}</p>
        </div>
      ) : rows.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 p-6 space-y-2">
          <p className="text-gray-900 font-medium">{t("empty")}</p>
          <p className="text-gray-500">{t("emptyDescription")}</p>
        </div>
      ) : (
        <ConnectedAppsList apps={rows} />
      )}
    </div>
  );
}
