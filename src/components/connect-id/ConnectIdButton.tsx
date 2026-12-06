"use client";

import { CircleAlert } from "lucide-react";
import { usePathname, useSearchParams } from "next/navigation";
import { useLocale } from "next-intl";
import { Suspense } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { extractBasePath } from "@/lib/utils/path";
import { type ConnectIdMessages, connectIdMessages } from "./messages";

interface ConnectIdButtonProps {
  /** Where to land after sign-in; defaults to the current page. */
  returnTo?: string | null;
  mode?: "signIn" | "create";
  className?: string;
}

/**
 * Sends the customer to Connect ID, the only way to sign in or sign up.
 * Shows the failure notice when the callback returns with `?error=connect_id`.
 */
export function ConnectIdButton({
  returnTo,
  mode = "signIn",
  className,
}: ConnectIdButtonProps) {
  const pathname = usePathname();
  const messages = connectIdMessages(useLocale());

  const query = new URLSearchParams({ return_to: returnTo || pathname });
  if (mode === "create") query.set("mode", "create");
  const href = `${extractBasePath(pathname)}/auth/connect-id/start?${query}`;

  return (
    <div className="space-y-4">
      <Suspense fallback={null}>
        <ConnectIdError messages={messages} />
      </Suspense>
      <Button asChild size="lg" className={className ?? "w-full"}>
        <a href={href}>
          {mode === "create" ? messages.create : messages.signIn}
        </a>
      </Button>
    </div>
  );
}

function ConnectIdError({ messages }: { messages: ConnectIdMessages }) {
  if (useSearchParams().get("error") !== "connect_id") return null;
  return (
    <Alert variant="destructive">
      <CircleAlert />
      <AlertDescription>{messages.error}</AlertDescription>
    </Alert>
  );
}
