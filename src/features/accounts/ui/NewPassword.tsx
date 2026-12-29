"use client";

import { useEffect, type SubmitEvent } from "react";

import { api } from "@/shared/client/api";
import { readNext } from "@/shared/client/next-param";
import { pathAfterSignIn } from "@/shared/domain/paths";
import { t } from "@/shared/i18n";
import { leaveFor } from "@/shared/client/leave";

import { SignInCard } from "./SignInCard";
import { useAction } from "@/shared/hooks/useAction";
import { useLoaded } from "@/shared/hooks/useLoaded";
import { fieldText } from "@/shared/client/form-text";

/** Where someone who signed in with a temporary password chooses their own; until then the rest of the app is closed to them. */
export function NewPassword() {
  // Without an answer a 401 already went to the login page.
  const { data: user } = useLoaded<{ username: string; must_change_password?: true }>("/api/auth/me");
  const username = user?.username ?? "";
  const { busy, error, setError, run } = useAction();

  useEffect(() => {
    if (user && !user.must_change_password) window.location.replace(pathAfterSignIn(readNext()));
  }, [user]);

  async function save(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const password = fieldText(fields, "new_password");
    if (password !== fieldText(fields, "repeat_password"))
      return setError(t("The two new passwords are not the same."));
    await run(async () => {
      await api("/api/auth/password", { method: "PUT", body: { new_password: password } });
      await leaveFor(pathAfterSignIn(readNext()));
    });
  }

  return (
    <SignInCard
      signedIn
      eyebrow={t("ONE LAST STEP")}
      title={t("Choose your password")}
      description={t("Replace the temporary password with one only you know.")}
      onSubmit={save}
      error={error}
      busy={busy}
      action={t("Save password")}
      busyAction={t("Saving...")}
    >
      {/* Tells password managers which account to save. */}
      <input name="username" type="text" autoComplete="username" value={username} readOnly hidden />
      <label className="form-field">
        <span>{t("New password")}</span>
        <input name="new_password" type="password" autoComplete="new-password" required />
        <small className="field-hint">{t("At least 10 characters.")}</small>
      </label>
      <label className="form-field">
        <span>{t("Repeat the new password")}</span>
        <input name="repeat_password" type="password" autoComplete="new-password" required />
      </label>
    </SignInCard>
  );
}
