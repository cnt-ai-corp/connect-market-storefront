"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import type { ConsentRequest } from "@/lib/connect-market/agent-consent";
import { decide } from "./actions";

export function ConsentForm({
  query,
  request,
}: {
  query: string;
  request: ConsentRequest;
}) {
  const t = useTranslations("agentConsent");
  const [pending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);

  const submit = (allow: boolean) => {
    setFailed(false);
    startTransition(async () => {
      const result = await decide(query, allow);
      if (result?.failed) setFailed(true);
    });
  };

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-6 space-y-4">
      <h2 className="text-lg font-medium text-gray-900">
        {t("heading", { client: request.client_name })}
      </h2>
      <p className="text-gray-700">{t("allows")}</p>
      <p className="text-gray-700">{t("cannot")}</p>
      <p className="text-sm text-gray-500">
        {t("redirect", { host: request.redirect_host })}
      </p>
      {failed && <p className="text-sm text-red-600">{t("error")}</p>}
      <div className="flex gap-3">
        <Button type="button" disabled={pending} onClick={() => submit(true)}>
          {t("allow")}
        </Button>
        <Button
          type="button"
          variant="secondary"
          disabled={pending}
          onClick={() => submit(false)}
        >
          {t("deny")}
        </Button>
      </div>
      <p className="text-sm text-gray-500">{t("revokeHint")}</p>
    </div>
  );
}
