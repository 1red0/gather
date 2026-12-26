"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";

import { api } from "@/lib/client/api";
import { showPalette } from "@/lib/client/theme";
import type { Palette } from "@/lib/domain/enums";
import { t, tServer } from "@/lib/i18n";

import { SignInCard } from "./SignInCard";
import { useHydrated } from "./useHydrated";

/** Only same-site paths are allowed as a post-login destination. */
function safeNext(): string {
  const next = new URLSearchParams(window.location.search).get("next");
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return "/dashboard";
  // Resolve it against this site and keep only the path, so whatever the
  // browser makes of it, the destination can't be another site.
  const url = new URL(next, window.location.origin);
  return url.origin === window.location.origin ? `${url.pathname}${url.search}${url.hash}` : "/dashboard";
}

export function LoginForm() {
  const hydrated = useHydrated();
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
    try {
      const { palette, weddings, must_change_password: temporary } = await api<{ palette: Palette; weddings: number; must_change_password?: true }>("/api/auth/login", { method: "POST", body: { username, password }, redirectOn401: false });
      showPalette(palette);
      // Full navigation so every page starts with the new session.
      // With several weddings (or none) they choose first: the page they
      // came from may have been about another one than the one that opens.
      window.location.assign(temporary ? "/new-password" : weddings === 1 ? safeNext() : "/weddings");
    } catch (loginError) {
      setError(tServer((loginError as Error).message));
      (form.elements.namedItem("password") as HTMLInputElement).value = "";
      setBusy(false);
    }
  }

  return (
    <SignInCard eyebrow={t("YOUR CELEBRATION")} title={t("Sign in")} description={t("Sign in to open your wedding plan.")} onSubmit={handleSubmit}>
      <label className="form-field">
        <span>{t("Username")}</span>
        <input
          name="username"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          required
        />
      </label>
      <label className="form-field">
        <span>{t("Password")}</span>
        <input
          name="password"
          type="password"
          autoComplete="current-password"
          required
        />
      </label>

      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="button button-primary login-submit" type="submit" disabled={busy || !hydrated} aria-busy={busy}>
        {busy ? t("Signing in...") : t("Sign in")}
      </button>
      <p className="login-other">{t("No account yet?")} <Link href="/sign-up">{t("Create an account")}</Link></p>
    </SignInCard>
  );
}
