"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";

import { api } from "@/lib/client/api";
import { readNext, useNext } from "@/lib/client/next-param";
import { showAppearance } from "@/lib/client/theme";
import type { Lettering, Look, Material, Palette } from "@/lib/domain/enums";
import { destinationAfterSignIn, withNext } from "@/lib/domain/paths";
import { t, tServer } from "@/lib/i18n";

import { GoogleResult, googleProblem } from "./GoogleSignIn";
import { SignInCard } from "./SignInCard";

const EXPIRED = "Your Google sign-in has expired. Continue with Google once more.";

export function LoginForm({ google }: { google: boolean }) {
  const next = useNext();
  /** What came of signing in with Google, or "link": they just did, and this password says whose account it opens. */
  const [googleResult, setGoogleResult] = useState<string | null>(null);
  const linking = googleResult === "link";
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // Read the fields themselves: what was typed or autofilled before the
    // page's script ran is in them, never in React state.
    const form = event.currentTarget;
    const fields = new FormData(form);
    const username = String(fields.get("username") ?? "");
    const password = String(fields.get("password") ?? "");
    setBusy(true);
    setError(null);
    if (!linking) setGoogleResult(null);
    try {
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
      });
      showAppearance(palette, look, lettering, material);
      // Full navigation so every page starts with the new session.
      window.location.assign(
        temporary ? withNext("/new-password", readNext()) : destinationAfterSignIn(readNext(), weddings),
      );
    } catch (loginError) {
      const { message } = loginError as Error;
      setError(tServer(message));
      // Nothing left to link: back to the usual form, which has the Google button.
      if (message === EXPIRED) setGoogleResult(null);
      (form.elements.namedItem("password") as HTMLInputElement).value = "";
      setBusy(false);
    }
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
      <label className="form-field">
        <span>{t("Password")}</span>
        <input name="password" type="password" autoComplete="current-password" required />
      </label>
    </SignInCard>
  );
}
