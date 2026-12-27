"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";

import { api } from "@/lib/client/api";
import { shownPalette } from "@/lib/client/theme";
import { undoChange } from "@/lib/client/undo";
import { loadPalette, pickPalette } from "@/lib/client/wedding-palette";
import type { Palette } from "@/lib/domain/enums";
import { t, tServer } from "@/lib/i18n";

import { GoogleMark, GoogleResult, googleProblem } from "./GoogleSignIn";
import { PalettePicker } from "./PalettePicker";
import { useCanEdit, usePlanner } from "./PlannerContext";
import { ThemeSwitch } from "./ThemeSwitch";
import { useToast } from "./Toast";
import { useHydrated } from "./useHydrated";

/** How this person can sign in (GET /api/auth/google/link). */
interface SignInMethods {
  /** Whether this server knows Google at all. */
  available: boolean;
  /** The linked Google account; null when there is none. */
  email: string | null;
  has_password: boolean;
}

/** What each person sets for themselves, view-only accounts included, and the wedding's colours for those who can edit. */
export function Settings() {
  const canEdit = useCanEdit();
  const [methods, setMethods] = useState<SignInMethods | null>(null);

  useEffect(() => {
    api<SignInMethods>("/api/auth/google/link")
      .then(setMethods)
      // Without an answer the page still offers what everyone has: a password to change.
      .catch(() => {});
  }, []);

  return (
    <section className="page-content" aria-labelledby="settings-title">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{t("YOUR ACCOUNT")}</p>
          <h1 id="settings-title">{t("Settings")}</h1>
          <p className="page-description">{t("How the app looks, and how you sign in.")}</p>
        </div>
      </div>
      <Appearance />
      {canEdit && <WeddingColours />}
      {methods && (methods.available || methods.email !== null) && (
        <GoogleAccount methods={methods} onUnlinked={() => setMethods({ ...methods, email: null })} />
      )}
      <ChangePassword hasPassword={methods?.has_password ?? true} onSaved={() => setMethods((current) => current && { ...current, has_password: true })} />
    </section>
  );
}

function Appearance() {
  return (
    <section className="insight-panel settings-panel" aria-labelledby="appearance-title">
      <div className="panel-heading">
        <h2 id="appearance-title">{t("Appearance")}</h2>
      </div>
      <ThemeSwitch labelledBy="appearance-title" />
      <small className="field-hint">{t("System follows your phone's or computer's setting. The choice is kept only on this device.")}</small>
    </section>
  );
}

/** The wedding's palette, the same for everyone: applied at once, with Undo. */
function WeddingColours() {
  const showToast = useToast();

  async function pick(palette: Palette) {
    if (palette === shownPalette()) return;
    try {
      const changeId = await pickPalette(palette);
      if (changeId === null) return;
      showToast(t("Wedding colours changed."), false, { label: t("Undo"), onClick: () => undo(changeId) });
    } catch (error) {
      showToast(tServer((error as Error).message), true);
    }
  }

  async function undo(changeId: number) {
    try {
      await undoChange(changeId);
      await loadPalette();
      showToast(t("Change undone."));
    } catch (error) {
      showToast(tServer((error as Error).message), true);
    }
  }

  return (
    <section className="insight-panel settings-panel" aria-labelledby="wedding-colours-title">
      <div className="panel-heading">
        <h2 id="wedding-colours-title">{t("Wedding colours")}</h2>
      </div>
      <PalettePicker labelledBy="wedding-colours-title" onPick={pick} />
      <small className="field-hint">{t("Everyone sees them: in the app, on your guests' invitations and in the PDFs.")}</small>
    </section>
  );
}

/** Linking a Google account, to sign in without the password, and unlinking it. */
function GoogleAccount({ methods: { available, email, has_password }, onUnlinked }: { methods: SignInMethods; onUnlinked: () => void }) {
  const showToast = useToast();
  const [invalid, setInvalid] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const passwordField = useRef<HTMLInputElement>(null);

  /** Back from Google: says how it went, once. */
  function tellResult(result: string | null) {
    if (result === null) return;
    const problem = googleProblem(result);
    if (problem) showToast(problem, true);
    else if (result === "linked") showToast(t("Google account linked. You can sign in with it from now on."));
    window.history.replaceState(null, "", window.location.pathname);
  }

  function refuse(message: string) {
    setInvalid(true);
    setError(message);
    passwordField.current?.focus();
  }

  async function link(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const password = String(new FormData(event.currentTarget).get("google_password") ?? "");
    if (!password) return refuse(t("Fill in the fields marked in red."));
    setBusy(true);
    setInvalid(false);
    setError(null);
    try {
      const { url } = await api<{ url: string }>("/api/auth/google/link", { method: "POST", body: { current_password: password } });
      window.location.assign(url);
    } catch (linkError) {
      const message = (linkError as Error).message;
      if (message === "Current password is incorrect") refuse(tServer(message));
      else setError(tServer(message));
      setBusy(false);
    }
  }

  async function unlink() {
    setBusy(true);
    try {
      await api("/api/auth/google/link", { method: "DELETE" });
      onUnlinked();
      showToast(t("Google account unlinked."));
    } catch (unlinkError) {
      showToast(tServer((unlinkError as Error).message), true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="insight-panel settings-panel" aria-labelledby="google-title">
      <GoogleResult onRead={tellResult} />
      <div className="panel-heading">
        <h2 id="google-title">{t("Sign in with Google")}</h2>
      </div>
      {email === null ? (
        <form className="settings-form" method="post" noValidate onSubmit={link}>
          <small className="field-hint">{t("Link your Google account to sign in without a password. Your password keeps working too.")}</small>
          <label className={`form-field${invalid ? " is-invalid" : ""}`}>
            <span>{t("Current password")}</span>
            <input name="google_password" type="password" autoComplete="current-password" ref={passwordField} aria-invalid={invalid || undefined} onChange={() => setInvalid(false)} />
          </label>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="button button-secondary" type="submit" disabled={busy || !available} aria-busy={busy}>
            <GoogleMark />
            {t("Link Google")}
          </button>
        </form>
      ) : (
        <div className="settings-form">
          <p className="google-account"><GoogleMark /><span>{email}</span></p>
          <small className="field-hint">
            {has_password ? t("You can sign in with this Google account or with your password.") : t("This is the only way you sign in. To unlink it, choose a password first.")}
          </small>
          <button className="button button-secondary" type="button" onClick={unlink} disabled={busy || !has_password} aria-busy={busy}>
            {t("Unlink Google")}
          </button>
        </div>
      )}
    </section>
  );
}

const MIN_PASSWORD = 10;

type Field = "current_password" | "new_password" | "repeat_password";

/** Changes the password, or sets the first one of someone who signs in with Google. */
function ChangePassword({ hasPassword, onSaved }: { hasPassword: boolean; onSaved: () => void }) {
  const showToast = useToast();
  const hydrated = useHydrated();
  const { username } = usePlanner();
  const form = useRef<HTMLFormElement>(null);
  const [invalid, setInvalid] = useState<readonly Field[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  /** Marks fields in red, says why, and moves to the first one. */
  function refuse(fields: readonly Field[], message: string) {
    setInvalid(fields);
    setError(message);
    (form.current?.elements.namedItem(fields[0]) as HTMLInputElement | null)?.focus();
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const target = event.currentTarget;
    const values = new FormData(target);
    const value = (field: Field) => String(values.get(field) ?? "");

    const empty = (["current_password", "new_password", "repeat_password"] as const).filter((field) => !value(field) && (hasPassword || field !== "current_password"));
    if (empty.length) return refuse(empty, t("Fill in the fields marked in red."));
    if (value("new_password").length < MIN_PASSWORD) return refuse(["new_password"], tServer("Password must be at least 10 characters"));
    if (value("new_password") !== value("repeat_password")) return refuse(["repeat_password"], t("The two new passwords are not the same."));

    setSaving(true);
    setInvalid([]);
    setError(null);
    try {
      await api("/api/auth/password", {
        method: "PUT",
        body: { ...(hasPassword && { current_password: value("current_password") }), new_password: value("new_password") },
      });
      target.reset();
      showToast(hasPassword ? t("Password changed. Other devices were signed out.") : t("Password saved. Other devices were signed out."));
      onSaved();
    } catch (saveError) {
      const message = (saveError as Error).message;
      if (message === "Current password is incorrect") refuse(["current_password"], tServer(message));
      else setError(tServer(message));
    } finally {
      setSaving(false);
    }
  }

  const field = (name: Field, label: string, autoComplete: string, hint?: string) => (
    <label className={`form-field${invalid.includes(name) ? " is-invalid" : ""}`}>
      <span>{label}</span>
      <input
        name={name}
        type="password"
        autoComplete={autoComplete}
        aria-invalid={invalid.includes(name) || undefined}
        onChange={() => setInvalid((current) => (current.includes(name) ? current.filter((other) => other !== name) : current))}
      />
      {hint && <small className="field-hint">{hint}</small>}
    </label>
  );

  return (
    <section className="insight-panel settings-panel" aria-labelledby="change-password-title">
      <div className="panel-heading">
        <h2 id="change-password-title">{hasPassword ? t("Change password") : t("Choose a password")}</h2>
      </div>
      {/* As on the sign-in form: the button waits for the page's script, and
          method="post" keeps the passwords out of the address even then. */}
      <form className="settings-form" method="post" noValidate ref={form} onSubmit={save}>
        {/* Tells password managers which account to update. */}
        <input name="username" type="text" autoComplete="username" value={username ?? ""} readOnly hidden />
        {hasPassword && field("current_password", t("Current password"), "current-password")}
        {field("new_password", t("New password"), "new-password", t("At least 10 characters."))}
        {field("repeat_password", t("Repeat the new password"), "new-password")}
        <small className="field-hint">
          {hasPassword
            ? t("You stay signed in here. Every other device using this account is signed out and needs the new password.")
            : t("You can then also sign in with your username, {username}, and this password. Your other devices are signed out.", { username: username ?? "" })}
        </small>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="button button-primary" type="submit" disabled={saving || !hydrated} aria-busy={saving}>
          {saving ? t("Saving...") : hasPassword ? t("Change password") : t("Save password")}
        </button>
      </form>
    </section>
  );
}
