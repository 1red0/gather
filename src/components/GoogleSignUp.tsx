"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";

import { api } from "@/lib/client/api";
import { showAppearance } from "@/lib/client/theme";
import { withNext } from "@/lib/domain/paths";
import { t, tServer } from "@/lib/i18n";

import { SignInCard } from "./SignInCard";

const URL = "/api/auth/google/sign-up";

interface NewGoogleAccount {
  email: string;
  /** A free one to start from. */
  username: string;
  /** Someone's Gather account has this email. */
  has_account: boolean;
  /** Where they were going. */
  next: string;
}

/** Where someone lands whose Google account opens no Gather account yet: they link the one they have, or make one. */
export function GoogleSignUp() {
  const [google, setGoogle] = useState<NewGoogleAccount | null>(null);
  /** Why there is no Google account to go on with; it is only remembered for a while. */
  const [gone, setGone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<NewGoogleAccount>(URL, { redirectOn401: false })
      .then(setGoogle)
      .catch((loadError: Error) => setGone(loadError.message));
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const username = String(new FormData(event.currentTarget).get("username") ?? "");
    setBusy(true);
    setError(null);
    try {
      const { next } = await api<{ next: string }>(URL, { method: "POST", body: { username }, redirectOn401: false });
      showAppearance();
      // A full page load, so every page starts with the new session.
      window.location.assign(next);
    } catch (signUpError) {
      setError(tServer((signUpError as Error).message));
      setBusy(false);
    }
  }

  const card = {
    eyebrow: t("ONE LAST STEP"),
    onSubmit: (event: FormEvent) => event.preventDefault(),
    error: null,
    busy: false,
  };

  if (gone !== null) {
    return (
      <SignInCard
        {...card}
        title={t("Create your account")}
        description={t("Go back to the sign-in page to start again.")}
        error={tServer(gone)}
        footer={
          <Link className="button button-primary login-submit" href="/login">
            {t("Back to sign in")}
          </Link>
        }
      />
    );
  }

  // Which of the two it is, making an account or linking one, is only known with the answer.
  if (google === null)
    return <SignInCard {...card} title={t("Continue with Google")} description={t("Gathering the details...")} />;

  const emailField = (
    <label className="form-field">
      <span>{t("Google account")}</span>
      <input value={google.email} readOnly />
    </label>
  );

  const link = withNext("/login?google=link", google.next);

  if (google.has_account) {
    return (
      <SignInCard
        {...card}
        title={t("You already have an account")}
        description={t(
          "There is a Gather account with this email. Sign in to it with its password once, and your Google account opens it from then on.",
        )}
        footer={
          <>
            <Link className="button button-primary login-submit" href={link}>
              {t("Sign in and link it")}
            </Link>
            <p className="login-note">
              {t("Not your account, or you no longer know its password? Ask whoever runs the app.")}
            </p>
          </>
        }
      >
        {emailField}
      </SignInCard>
    );
  }

  return (
    <SignInCard
      {...card}
      title={t("Is this your first time here?")}
      description={t("No Gather account is linked to this Google account yet.")}
      onSubmit={handleSubmit}
      error={error}
      busy={busy}
      action={t("Create account")}
      busyAction={t("Creating the account...")}
      footer={
        <p className="login-note">
          {t(
            "Gather keeps your username, your Google account's email and number, and what you add to your weddings. Whoever runs the app can open them.",
          )}
        </p>
      }
    >
      <div className="link-existing">
        <p>
          {t(
            "Do you already sign in to Gather with a username? Then don't make a second account, which would be empty: link the one you have.",
          )}
        </p>
        <Link className="button button-secondary" href={link}>
          {t("Sign in and link it")}
        </Link>
      </div>
      <p className="login-or">
        <span>{t("or make a new account")}</span>
      </p>
      {emailField}
      <label className="form-field">
        <span>{t("Username")}</span>
        <input
          name="username"
          defaultValue={google.username}
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={64}
          required
        />
        <small className="field-hint">{t("3-64 characters: letters, digits, dot, dash or underscore.")}</small>
      </label>
    </SignInCard>
  );
}
