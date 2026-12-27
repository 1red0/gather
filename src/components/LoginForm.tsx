"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";

import { api } from "@/lib/client/api";
import { invitePath, nextPath, useInviteQuery } from "@/lib/client/next-path";
import { showPalette } from "@/lib/client/theme";
import type { Palette } from "@/lib/domain/enums";
import { t, tServer } from "@/lib/i18n";

import { SignInCard } from "./SignInCard";

export function LoginForm() {
  const inviteQuery = useInviteQuery();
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
      // An invitation goes first, whatever else they could open.
      window.location.assign(temporary ? `/new-password${inviteQuery}` : (invitePath() ?? (weddings === 1 ? nextPath() : "/weddings")));
    } catch (loginError) {
      setError(tServer((loginError as Error).message));
      (form.elements.namedItem("password") as HTMLInputElement).value = "";
      setBusy(false);
    }
  }

  return (
    <SignInCard
      eyebrow={t("YOUR CELEBRATION")}
      title={t("Sign in")}
      description={t("Sign in to open your wedding plan.")}
      onSubmit={handleSubmit}
      error={error}
      busy={busy}
      action={t("Sign in")}
      busyAction={t("Signing in...")}
      footer={<p className="login-other">{t("No account yet?")} <Link href={`/sign-up${inviteQuery}`}>{t("Create an account")}</Link></p>}
    >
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
    </SignInCard>
  );
}
