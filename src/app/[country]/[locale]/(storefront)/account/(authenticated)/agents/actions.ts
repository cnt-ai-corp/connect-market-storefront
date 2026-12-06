"use server";

import { revalidatePath } from "next/cache";
import { revokeConnectedApp } from "@/lib/connect-market/connected-apps";

export async function revokeApp(
  id: string,
): Promise<{ failed: true } | undefined> {
  try {
    await revokeConnectedApp(id);
  } catch {
    return { failed: true };
  }
  revalidatePath("/[country]/[locale]/account/agents", "page");
  return undefined;
}
