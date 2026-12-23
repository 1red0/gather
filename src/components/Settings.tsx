"use client";

import { useRef, useState, type FormEvent } from "react";

import { api } from "@/lib/client/api";
import { shownPalette } from "@/lib/client/theme";
import { undoChange } from "@/lib/client/undo";
import { loadPalette, pickPalette } from "@/lib/client/wedding-palette";
import type { Palette } from "@/lib/domain/enums";
import { t, tServer } from "@/lib/i18n";

import { PalettePicker } from "./PalettePicker";
import { useCanEdit, usePlanner } from "./PlannerContext";
import { ThemeSwitch } from "./ThemeSwitch";
import { useToast } from "./Toast";
import { useHydrated } from "./useHydrated";

/** What each person sets for themselves, view-only accounts included, and the wedding's colours for those who can edit. */
export function Settings() {
  const canEdit = useCanEdit();
  return (
    <section className="page-content" aria-labelledby="settings-title">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{t("YOUR ACCOUNT")}</p>
          <h1 id="settings-title">{t("Settings")}</h1>
          <p className="page-description">{t("How the app looks, and your password.")}</p>
        </div>
      </div>
      <Appearance />
      {canEdit && <WeddingColours />}
      <ChangePassword />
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

const MIN_PASSWORD = 10;

type Field = "current_password" | "new_password" | "repeat_password";

function ChangePassword() {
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

    const empty = (["current_password", "new_password", "repeat_password"] as const).filter((field) => !value(field));
    if (empty.length) return refuse(empty, t("Fill in the fields marked in red."));
    if (value("new_password").length < MIN_PASSWORD) return refuse(["new_password"], tServer("Password must be at least 10 characters"));
    if (value("new_password") !== value("repeat_password")) return refuse(["repeat_password"], t("The two new passwords are not the same."));

    setSaving(true);
    setInvalid([]);
    setError(null);
    try {
      await api("/api/auth/password", {
        method: "PUT",
        body: { current_password: value("current_password"), new_password: value("new_password") },
      });
      target.reset();
      showToast(t("Password changed. Other devices were signed out."));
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
        <h2 id="change-password-title">{t("Change password")}</h2>
      </div>
      {/* As on the sign-in form: the button waits for the page's script, and
          method="post" keeps the passwords out of the address even then. */}
      <form className="settings-form" method="post" noValidate ref={form} onSubmit={save}>
        {/* Tells password managers which account to update. */}
        <input name="username" type="text" autoComplete="username" value={username ?? ""} readOnly hidden />
        {field("current_password", t("Current password"), "current-password")}
        {field("new_password", t("New password"), "new-password", t("At least 10 characters."))}
        {field("repeat_password", t("Repeat the new password"), "new-password")}
        <small className="field-hint">
          {t("You stay signed in here. Every other device using this account is signed out and needs the new password.")}
        </small>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="button button-primary" type="submit" disabled={saving || !hydrated} aria-busy={saving}>
          {saving ? t("Saving...") : t("Change password")}
        </button>
      </form>
    </section>
  );
}
