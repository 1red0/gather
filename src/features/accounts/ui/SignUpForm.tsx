"use client";

import Link from "next/link";
import { type SubmitEvent } from "react";

import { api } from "@/shared/client/api";
import { failedWith, refusalText } from "@/shared/client/error-text";
import { markField } from "@/shared/client/field-problems";
import { readNext, useNext } from "@/shared/client/next-param";
import { showAppearance } from "@/shared/appearance/theme";
import { destinationAfterSignIn, isInvitation, withNext } from "@/shared/domain/paths";
import { t } from "@/shared/i18n";
import { leaveFor } from "@/shared/client/leave";

import { SignInCard } from "./SignInCard";
import { useAction } from "@/shared/hooks/useAction";
import { PasswordField } from "@/shared/ui/PasswordField";
import { fieldText } from "@/shared/client/form-text";

/** The field that each refusal is about, to mark it. */
const WRONG_FIELDS = [
  ["usernameTaken", "username"],
  ["usernameNotValid", "username"],
  ["emailHasAccount", "email"],
  ["emailNotValid", "email"],
] as const;

/** Where anyone makes an account; it opens on the Weddings page, to make the first wedding. */
export function SignUpForm({ google }: { google: boolean }) {
  const next = useNext();
  const { busy, error, run } = useAction();

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    // As on the sign-in form: what was typed before the script ran is only in the fields.
    const form = event.currentTarget;
    const fields = new FormData(form);
    const username = fieldText(fields, "username");
    const email = fieldText(fields, "email");
    const password = fieldText(fields, "password");
    await run(async () => {
      await api("/api/auth/sign-up", {
        method: "POST",
        body: { username, email, password },
        redirectOn401: false,
      }).catch((refused: unknown) => {
        const wrong = WRONG_FIELDS.find(([code]) => failedWith(refused, code));
        if (wrong) markField(form.elements.namedItem(wrong[1]) as HTMLInputElement);
        throw refused;
      });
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
          pattern="\s*[A-Za-z0-9._\-]{3,64}\s*"
          data-problem={refusalText({ code: "usernameNotValid" })}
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
          pattern="\s*[^@\s]+@[^@\s]+\.[^@\s]+\s*"
          data-problem={refusalText({ code: "emailNotValid" })}
          required
        />
        <small className="field-hint">
          {t("Nothing is sent to it. It makes sure each person has only one account.")}
        </small>
      </label>
      <PasswordField
        name="password"
        label={t("Password")}
        hint={t("At least 10 characters. Keep it somewhere safe: the app can't send you a new one.")}
        autoComplete="new-password"
        pattern=".{10,}"
        data-problem={t("At least 10 characters.")}
        required
      />
      <PasswordField
        name="repeat_password"
        label={t("Repeat the password")}
        autoComplete="new-password"
        data-repeats="password"
        required
      />
    </SignInCard>
  );
}
