"use client";

import { useEffect, useState, type FormEvent } from "react";

import { api } from "@/lib/client/api";
import { readNext } from "@/lib/client/next-param";
import { pathAfterSignIn } from "@/lib/domain/paths";
import { t, tServer } from "@/lib/i18n";

import { SignInCard } from "./SignInCard";

/** Where someone who signed in with a temporary password chooses their own; until then the rest of the app is closed to them. */
export function NewPassword() {
  const [username, setUsername] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<{ username: string; must_change_password?: true }>("/api/auth/me")
      .then((user) => {
        setUsername(user.username);
        if (!user.must_change_password) window.location.replace(pathAfterSignIn(readNext()));
      })
      .catch(() => {
        // A 401 already redirected to the login page.
      });
  }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const password = String(fields.get("new_password") ?? "");
    if (password !== String(fields.get("repeat_password") ?? ""))
      return setError(t("The two new passwords are not the same."));
    setBusy(true);
    setError(null);
    try {
      await api("/api/auth/password", { method: "PUT", body: { new_password: password } });
      // A full page load, so every page starts with the new session.
      window.location.assign(pathAfterSignIn(readNext()));
    } catch (saveError) {
      setError(tServer((saveError as Error).message));
      setBusy(false);
    }
  }

  return (
    <SignInCard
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
