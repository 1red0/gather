"use client";

import { useEffect, useState, type FormEvent } from "react";

import { api } from "@/lib/client/api";
import { t, tServer } from "@/lib/i18n";

import { QuickSwitches } from "./QuickSwitches";
import { useHydrated } from "./useHydrated";

/** Where someone who signed in with a temporary password chooses their own; until then the rest of the app is closed to them. */
export function NewPassword() {
  const hydrated = useHydrated();
  const [username, setUsername] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<{ username: string; must_change_password?: true }>("/api/auth/me")
      .then((user) => {
        setUsername(user.username);
        if (!user.must_change_password) window.location.replace("/dashboard");
      })
      .catch(() => {
        // A 401 already redirected to the login page.
      });
  }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const password = String(fields.get("new_password") ?? "");
    if (password !== String(fields.get("repeat_password") ?? "")) return setError(t("The two new passwords are not the same."));
    setBusy(true);
    setError(null);
    try {
      await api("/api/auth/password", { method: "PUT", body: { new_password: password } });
      // A full page load, so every page starts with the new session.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/dashboard");
    } catch (saveError) {
      setError(tServer((saveError as Error).message));
      setBusy(false);
    }
  }

  return (
    <main className="login-page">
      {/* As on the sign-in form: the button waits for the page's script, and
          method="post" keeps the passwords out of the address even then. */}
      <form className="login-card" method="post" onSubmit={save}>
        <QuickSwitches className="card-switches" />
        <div className="brand login-brand">
          <span className="brand-mark" aria-hidden="true">G</span>
          <span className="brand-name">gather<span>.</span></span>
        </div>
        <p className="eyebrow">{t("ONE LAST STEP")}</p>
        <h1>{t("Choose your password")}</h1>
        <p className="page-description">{t("Replace the temporary password with one only you know.")}</p>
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
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="button button-primary login-submit" type="submit" disabled={busy || !hydrated} aria-busy={busy}>
          {busy ? t("Saving...") : t("Save password")}
        </button>
      </form>
    </main>
  );
}
