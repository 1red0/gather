"use client";

import { api } from "@/shared/client/api";
import { t } from "@/shared/i18n";
import { usePlanner } from "@/shared/ui/PlannerContext";
import { useToast } from "@/shared/ui/Toast";

import { AccountField } from "./AccountField";

/** The email that keeps this person from ending up with a second account. */
export function Email({
  email,
  linked,
  onSaved,
}: {
  email: string | null;
  linked: boolean;
  onSaved: (email: string) => void;
}) {
  const showToast = useToast();
  const { reloadAccount } = usePlanner();

  async function save(typed: string) {
    const saved = await api<{ email: string }>("/api/auth/email", { method: "PUT", body: { email: typed } });
    onSaved(saved.email);
    // The notice on the dashboard goes by it.
    reloadAccount();
    showToast(t("Email saved."));
    return saved.email;
  }

  return (
    <AccountField
      id="email"
      title={t("Email")}
      label={t("Your email")}
      hint={
        linked
          ? t("This is the email of your linked Google account. To change it, unlink Google first.")
          : t("Nothing is sent to it. It makes sure nobody, you included, makes a second account with it.")
      }
      value={email ?? ""}
      saveLabel={t("Save email")}
      onSave={save}
      type="email"
      autoComplete="email"
      maxLength={254}
      readOnly={linked}
    />
  );
}
