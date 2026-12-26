"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";

import { api } from "@/lib/client/api";
import { showPalette } from "@/lib/client/theme";
import { t, tServer } from "@/lib/i18n";

import { SignInCard } from "./SignInCard";
import { useHydrated } from "./useHydrated";

/** Where anyone makes an account; it opens on the Weddings page, to make the first wedding. */
export function SignUpForm() {
  const hydrated = useHydrated();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // As on the sign-in form: what was typed before the script ran is only in the fields.
    const fields = new FormData(event.currentTarget);
    const username = String(fields.get("username") ?? "");
    const password = String(fields.get("password") ?? "");
    if (password !== String(fields.get("repeat_password") ?? "")) return setError(t("The two passwords are not the same."));
    setBusy(true);
    setError(null);
    try {
      await api("/api/auth/sign-up", { method: "POST", body: { username, password }, redirectOn401: false });
      showPalette("green");
      // A full page load, so every page starts with the new session.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/weddings");
    } catch (signUpError) {
      setError(tServer((signUpError as Error).message));
      setBusy(false);
    }
  }

  return (
    <SignInCard
      eyebrow={t("PLAN YOUR OWN WEDDING")}
      title={t("Create an account")}
      description={t("Then you make a wedding of your own, or someone adds you to theirs.")}
      onSubmit={handleSubmit}
    >
      <label className="form-field">
        <span>{t("Username")}</span>
        <input name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={64} required />
        <small className="field-hint">{t("3-64 characters: letters, digits, dot, dash or underscore.")}</small>
      </label>
      <label className="form-field">
        <span>{t("Password")}</span>
        <input name="password" type="password" autoComplete="new-password" required />
        <small className="field-hint">{t("At least 10 characters. Keep it somewhere safe: the app has no email address to send you a new one.")}</small>
      </label>
      <label className="form-field">
        <span>{t("Repeat the password")}</span>
        <input name="repeat_password" type="password" autoComplete="new-password" required />
      </label>

      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="button button-primary login-submit" type="submit" disabled={busy || !hydrated} aria-busy={busy}>
        {busy ? t("Creating the account...") : t("Create account")}
      </button>
      <p className="login-other">{t("Already have an account?")} <Link href="/login">{t("Sign in")}</Link></p>
      <p className="login-note">{t("Gather keeps your username, your password in a form nobody can read, and what you add to your weddings.")}</p>
    </SignInCard>
  );
}
