"use client";

import { useState, type FormEvent, type ReactNode } from "react";

import { t, tServer } from "@/lib/i18n";

import { SmallDialog } from "./SmallDialog";

/** Asks for a whole number from 1. `notes` says what the typed one would mean; with `onEmpty` the field may be left empty. */
export function NumberDialog({ title, label, hint, before, max, notes, onSave, onEmpty, onClose }: {
  title: string;
  label: string;
  hint: ReactNode;
  /** Null for an empty field. */
  before: number | null;
  max: number;
  notes?: (typed: number) => Array<string | false>;
  onSave: (typed: number) => Promise<void>;
  onEmpty?: () => Promise<void>;
  onClose: () => void;
}) {
  const start = before === null ? "" : String(before);
  const [typed, setTyped] = useState(start);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const value = Number(typed);
  const valid = Number.isInteger(value) && value >= 1 && value <= max;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // A number field also reads as empty while what is in it isn't a number.
    const empty = typed === "" && !event.currentTarget.querySelector("input")?.validity.badInput;
    const action = empty && onEmpty ? onEmpty : valid ? () => onSave(value) : null;
    if (!action) return setError(t("Fill in a whole number from 1 to {n}.", { n: max }));
    setSaving(true);
    setError(null);
    try {
      await action();
    } catch (failure) {
      setError(tServer((failure as Error).message));
      setSaving(false);
    }
  }

  return (
    <SmallDialog title={title} isDirty={() => saving || typed !== start} onClose={onClose}>
      {(close) => (
        <form className="member-form" noValidate onSubmit={save}>
          <label className={`form-field${error ? " is-invalid" : ""}`}>
            <span>{label}</span>
            <input name="number" type="number" inputMode="numeric" min={1} max={max} step={1} value={typed} aria-invalid={error !== null || undefined} onChange={(event) => setTyped(event.target.value)} />
            <small className="field-hint">{hint}</small>
          </label>
          {notes && (
            <div className="storage-notes" role="status">
              {valid && notes(value).map((note) => note && <p className="inline-notice" key={note}>{note}</p>)}
            </div>
          )}
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="link-dialog-actions">
            <button className="button button-secondary" type="button" onClick={close}>{t("Cancel")}</button>
            <button className="button button-primary" type="submit" disabled={saving || typed === start} aria-busy={saving}>{t("Save")}</button>
          </div>
        </form>
      )}
    </SmallDialog>
  );
}
