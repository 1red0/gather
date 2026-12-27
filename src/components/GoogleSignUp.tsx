"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";

import { api } from "@/lib/client/api";
import { showPalette } from "@/lib/client/theme";
import { t, tServer } from "@/lib/i18n";

import { SignInCard } from "./SignInCard";

const URL = "/api/auth/google/sign-up";

/** Where someone lands whose Google account opens no Gather account yet: they make one, or link the one they have. */
export function GoogleSignUp() {
  const [email, setEmail] = useState<string | null>(null);
  /** Why there is no Google account to go on with; it is only remembered for a while. */
  const [gone, setGone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const usernameField = useRef<HTMLInputElement>(null);

  useEffect(() => {
    api<{ email: string; username: string }>(URL, { redirectOn401: false })
      .then((google) => {
        setEmail(google.email);
        // Only a start: what they have typed by now stays.
        if (usernameField.current && !usernameField.current.value) usernameField.current.value = google.username;
      })
      .catch((loadError: Error) => setGone(loadError.message));
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const username = String(new FormData(event.currentTarget).get("username") ?? "");
    setBusy(true);
    setError(null);
    try {
      await api(URL, { method: "POST", body: { username }, redirectOn401: false });
      showPalette("green");
      // A full page load, so every page starts with the new session.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/weddings");
    } catch (signUpError) {
      setError(tServer((signUpError as Error).message));
      setBusy(false);
    }
  }

  if (gone !== null) {
    return (
      <SignInCard
        eyebrow={t("ONE LAST STEP")}
        title={t("Create your account")}
        description={t("Go back to the sign-in page to start again.")}
        onSubmit={(event) => event.preventDefault()}
        error={tServer(gone)}
        busy={false}
        footer={<Link className="button button-primary login-submit" href="/login">{t("Back to sign in")}</Link>}
      />
    );
  }

  return (
    <SignInCard
      eyebrow={t("ONE LAST STEP")}
      title={t("Create your account")}
      description={t("No Gather account is linked to this Google account yet. Choose a username to make one.")}
      onSubmit={handleSubmit}
      error={error}
      busy={busy}
      action={t("Create account")}
      busyAction={t("Creating the account...")}
      footer={
        <>
          <p className="login-other">{t("Already have an account?")} <Link href="/login?google=link">{t("Sign in and link it")}</Link></p>
          <p className="login-note">{t("Gather keeps your username, your Google account's email and number, and what you add to your weddings. Whoever runs the app can open them.")}</p>
        </>
      }
    >
      <label className="form-field">
        <span>{t("Google account")}</span>
        <input value={email ?? ""} readOnly />
      </label>
      <label className="form-field">
        <span>{t("Username")}</span>
        <input name="username" ref={usernameField} autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={64} required />
        <small className="field-hint">{t("3-64 characters: letters, digits, dot, dash or underscore.")}</small>
      </label>
    </SignInCard>
  );
}
