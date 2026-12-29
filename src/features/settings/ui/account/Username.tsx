"use client";

import { api } from "@/shared/client/api";
import { t } from "@/shared/i18n";
import { usePlanner } from "@/shared/ui/PlannerContext";
import { useToast } from "@/shared/ui/Toast";

import { AccountField } from "./AccountField";

/** The name this person signs in with, and which the others in their weddings see. */
export function Username({ username }: { username: string }) {
  const showToast = useToast();
  const { reloadAccount } = usePlanner();

  async function save(typed: string) {
    const saved = await api<{ username: string }>("/api/auth/username", { method: "PUT", body: { username: typed } });
    // The menu shows it.
    reloadAccount();
    showToast(t("Username saved."));
    return saved.username;
  }

  return (
    <AccountField
      id="username"
      title={t("Username")}
      label={t("Your username")}
      hint={t(
        "3-64 characters: letters, digits, dot, dash or underscore. The people in your weddings see it. If you sign in with a password, use the new one from then on.",
      )}
      value={username}
      saveLabel={t("Save username")}
      onSave={save}
      autoComplete="username"
      maxLength={64}
    />
  );
}
