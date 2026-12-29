"use client";

import { useRef, useState, type ReactNode } from "react";

import { t } from "@/lib/i18n";

import { SmallDialog } from "./SmallDialog";
import { useSaving } from "./useSaving";

/** Asks for a whole number from 1. `notes` says what the typed one would mean; with `onEmpty` the field may be left empty. */
export function NumberDialog({
  title,
  label,
  hint,
  before,
  max,
  notes,
  onSave,
  onEmpty,
  onClose,
}: {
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
  const inputRef = useRef<HTMLInputElement>(null);
  const start = before === null ? "" : String(before);
  const [typed, setTyped] = useState(start);
  const value = Number(typed);
  const valid = Number.isInteger(value) && value >= 1 && value <= max;
  const { error, saving, submit } = useSaving(async () => {
    // A number field also reads as empty while what is in it isn't a number.
    if (typed === "" && onEmpty && !inputRef.current?.validity.badInput) return onEmpty();
    if (!valid) throw new Error(t("Fill in a whole number from 1 to {n}.", { n: max }));
    return onSave(value);
  });

  return (
    <SmallDialog title={title} isDirty={() => saving || typed !== start} onClose={onClose}>
      {(close) => (
        <form className="member-form" noValidate onSubmit={submit}>
          <label className={`form-field${error ? " is-invalid" : ""}`}>
            <span>{label}</span>
            <input
              ref={inputRef}
              name="number"
              type="number"
              inputMode="numeric"
              min={1}
              max={max}
              step={1}
              value={typed}
              aria-invalid={error !== null || undefined}
              onChange={(event) => setTyped(event.target.value)}
            />
            <small className="field-hint">{hint}</small>
          </label>
          {notes && (
            <div className="storage-notes" role="status">
              {valid &&
                notes(value).map(
                  (note) =>
                    note && (
                      <p className="inline-notice" key={note}>
                        {note}
                      </p>
                    ),
                )}
            </div>
          )}
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <div className="link-dialog-actions">
            <button className="button button-secondary" type="button" onClick={close}>
              {t("Cancel")}
            </button>
            <button
              className="button button-primary"
              type="submit"
              disabled={saving || typed === start}
              aria-busy={saving}
            >
              {t("Save")}
            </button>
          </div>
        </form>
      )}
    </SmallDialog>
  );
}
