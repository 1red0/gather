"use client";

import Link from "next/link";
import { type FormEvent } from "react";

import { api } from "@/shared/client/api";
import { readNext, useNext } from "@/shared/client/next-param";
import { showAppearance } from "@/shared/appearance/theme";
import { destinationAfterSignIn, isInvitation, withNext } from "@/shared/domain/paths";
import { t } from "@/shared/i18n";
import { leaveFor } from "@/shared/client/leave";

import { SignInCard } from "./SignInCard";
import { useAction } from "@/shared/hooks/useAction";

/** Where anyone makes an account; it opens on the Weddings page, to make the first wedding. */
export function SignUpForm({ google }: { google: boolean }) {
  const next = useNext();
  const { busy, error, setError, run } = useAction();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // As on the sign-in form: what was typed before the script ran is only in the fields.
    const fields = new FormData(event.currentTarget);
    const username = String(fields.get("username") ?? "");
    const email = String(fields.get("email") ?? "");
    const password = String(fields.get("password") ?? "");
    if (password !== String(fields.get("repeat_password") ?? ""))
      return setError(t("The two passwords are not the same."));
    await run(async () => {
      await api("/api/auth/sign-up", { method: "POST", body: { username, email, password }, redirectOn401: false });
      showAppearance();
      await leaveFor(destinationAfterSignIn(readNext(), 0));
    });
  }

  return (
    <SignInCard
      eyebrow={t("PLAN YOUR OWN WEDDING")}
      title={t("Create an account")}
      description={
        isInvitation(next)
          ? t("Then you join the wedding you were invited to.")
          : t("Then you make a wedding of your own, or someone invites you to theirs.")
      }
      onSubmit={handleSubmit}
      error={error}
      busy={busy}
      action={t("Create account")}
      busyAction={t("Creating the account...")}
      google={google}
      footer={
        <>
          <p className="login-other">
            {t("Already have an account?")} <Link href={withNext("/login", next)}>{t("Sign in")}</Link>
          </p>
          <p className="login-note">
            {t(
              "Gather keeps your username, your email, your password in a form nobody can read, and what you add to your weddings. Whoever runs the app can open them.",
            )}
          </p>
        </>
      }
    >
      <label className="form-field">
        <span>{t("Username")}</span>
        <input
          name="username"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={64}
          required
        />
        <small className="field-hint">{t("3-64 characters: letters, digits, dot, dash or underscore.")}</small>
      </label>
      <label className="form-field">
        <span>{t("Email")}</span>
        <input
          name="email"
          type="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={254}
          required
        />
        <small className="field-hint">
          {t("Nothing is sent to it. It makes sure each person has only one account.")}
        </small>
      </label>
      <label className="form-field">
        <span>{t("Password")}</span>
        <input name="password" type="password" autoComplete="new-password" required />
        <small className="field-hint">
          {t("At least 10 characters. Keep it somewhere safe: the app can't send you a new one.")}
        </small>
      </label>
      <label className="form-field">
        <span>{t("Repeat the password")}</span>
        <input name="repeat_password" type="password" autoComplete="new-password" required />
      </label>
    </SignInCard>
  );
}
