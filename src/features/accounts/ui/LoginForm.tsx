"use client";

import Link from "next/link";
import { useState, type SubmitEvent } from "react";

import { api } from "@/shared/client/api";
import { readNext, useNext } from "@/shared/client/next-param";
import { showAppearance } from "@/shared/appearance/theme";
import type { Lettering, Look, Material, Palette } from "@/shared/domain/enums";
import { destinationAfterSignIn, withNext } from "@/shared/domain/paths";
import { t } from "@/shared/i18n";
import { leaveFor } from "@/shared/client/leave";
import { isNoConnection } from "@/shared/client/connection";
import { failedWith } from "@/shared/client/error-text";

import { GoogleResult, googleProblem } from "./GoogleSignIn";
import { SignInCard } from "./SignInCard";
import { useAction } from "@/shared/hooks/useAction";
import { PasswordField } from "@/shared/ui/PasswordField";
import { fieldText } from "@/shared/client/form-text";

export function LoginForm({ google }: { google: boolean }) {
  const next = useNext();
  /** What came of signing in with Google, or "link": they just did, and this password says whose account it opens. */
  const [googleResult, setGoogleResult] = useState<string | null>(null);
  const linking = googleResult === "link";
  const { busy, error, run } = useAction();

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    // Read the fields themselves: what was typed or autofilled before the
    // page's script ran is in them, never in React state.
    const form = event.currentTarget;
    const fields = new FormData(form);
    const username = fieldText(fields, "username");
    const password = fieldText(fields, "password");
    if (!linking) setGoogleResult(null);
    await run(async () => {
      const {
        palette,
        look,
        lettering,
        material,
        weddings,
        must_change_password: temporary,
      } = await api<{
        palette: Palette;
        look: Look;
        lettering: Lettering;
        material: Material;
        weddings: number;
        must_change_password?: true;
      }>("/api/auth/login", {
        method: "POST",
        body: { username, password, ...(linking && { link_google: true }) },
        redirectOn401: false,
      }).catch((refused: unknown) => {
        // Nothing left to link: back to the usual form, which has the Google button.
        if (failedWith(refused, "googleExpired")) setGoogleResult(null);
        if (!isNoConnection(refused)) (form.elements.namedItem("password") as HTMLInputElement).value = "";
        throw refused;
      });
      showAppearance(palette, look, lettering, material);
      await leaveFor(temporary ? withNext("/new-password", readNext()) : destinationAfterSignIn(readNext(), weddings));
    });
  }

  return (
    <SignInCard
      eyebrow={linking ? t("ONE LAST STEP") : t("YOUR CELEBRATION")}
      title={linking ? t("Link your Google account") : t("Sign in")}
      description={
        linking
          ? t("Sign in with your password once. From then on, your Google account opens your account too.")
          : t("Sign in to open your wedding plan.")
      }
      onSubmit={handleSubmit}
      error={error ?? googleProblem(googleResult)}
      busy={busy}
      action={linking ? t("Sign in and link") : t("Sign in")}
      busyAction={t("Signing in...")}
      google={google && !linking}
      footer={
        <p className="login-other">
          {t("No account yet?")}{" "}
          <Link href={linking ? "/sign-up/google" : withNext("/sign-up", next)}>{t("Create an account")}</Link>
        </p>
      }
    >
      <GoogleResult onRead={setGoogleResult} />
      <label className="form-field">
        <span>{t("Username")}</span>
        <input name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} required />
      </label>
      <PasswordField name="password" label={t("Password")} autoComplete="current-password" required />
    </SignInCard>
  );
}
