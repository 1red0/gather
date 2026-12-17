"use client";

import { useState, type FormEvent } from "react";

import { api } from "@/lib/client/api";
import { t, tServer } from "@/lib/i18n";

import { LanguageSwitch } from "./Language";

/** Only same-site paths are allowed as a post-login destination. */
function safeNext(): string {
  const next = new URLSearchParams(window.location.search).get("next");
  return next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : "/dashboard";
}

export function LoginForm() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api("/api/auth/login", { method: "POST", body: { username, password }, redirectOn401: false });
      // Full navigation so every page starts with the new session.
      window.location.assign(safeNext());
    } catch (loginError) {
      setError(tServer((loginError as Error).message));
      setPassword("");
      setBusy(false);
    }
  }

  return (
    <main className="login-page">
      <form className="login-card" onSubmit={handleSubmit}>
        <LanguageSwitch className="card-lang" />
        <div className="brand login-brand">
          <span className="brand-mark" aria-hidden="true">G</span>
          <span className="brand-name">gather<span>.</span></span>
        </div>
        <p className="eyebrow">{t("YOUR CELEBRATION")}</p>
        <h1>{t("Sign in")}</h1>
        <p className="page-description">{t("Use the account you were given to open the wedding plan.")}</p>

        <label className="form-field">
          <span>{t("Username")}</span>
          <input
            name="username"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            required
            autoFocus
            value={username}
            onChange={(event) => setUsername(event.target.value)}
          />
        </label>
        <label className="form-field">
          <span>{t("Password")}</span>
          <input
            name="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </label>

        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="button button-primary login-submit" type="submit" disabled={busy}>
          {busy ? t("Signing in...") : t("Sign in")}
        </button>
      </form>
    </main>
  );
}
