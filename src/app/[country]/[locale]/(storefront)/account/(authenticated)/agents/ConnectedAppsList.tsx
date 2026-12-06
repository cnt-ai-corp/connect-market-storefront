"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { revokeApp } from "./actions";

export interface ConnectedAppRow {
  id: string;
  name: string;
  connected: string;
  lastUsed: string;
}

export function ConnectedAppsList({ apps }: { apps: ConnectedAppRow[] }) {
  const t = useTranslations("connectedApps");
  const router = useRouter();
  const [failed, setFailed] = useState(false);

  const revoke = async (id: string) => {
    setFailed(false);
    const result = await revokeApp(id);
    if (result?.failed) {
      setFailed(true);
      return;
    }
    router.refresh();
  };

  return (
    <div className="space-y-4">
      {failed && (
        <p role="alert" className="text-sm text-red-600">
          {t("revokeError")}
        </p>
      )}
      {apps.map((app) => (
        <AppRow key={app.id} app={app} onRevoke={revoke} />
      ))}
    </div>
  );
}

function AppRow({
  app,
  onRevoke,
}: {
  app: ConnectedAppRow;
  onRevoke: (id: string) => Promise<void>;
}) {
  const t = useTranslations("connectedApps");
  const [pending, startTransition] = useTransition();

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="space-y-1">
        <p className="font-medium text-gray-900">{app.name}</p>
        <p className="text-sm text-gray-500">
          {t("connectedAt")}: {app.connected}
        </p>
        <p className="text-sm text-gray-500">
          {t("lastUsedAt")}: {app.lastUsed}
        </p>
      </div>
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button variant="destructive" size="sm" disabled={pending}>
            {t("disconnect")}
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("confirmTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("confirmDescription", { name: app.name })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("cancel")}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => startTransition(() => onRevoke(app.id))}
            >
              {t("confirmDisconnect")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
