"use client";

import { useState } from "react";

import { api } from "@/shared/client/api";
import { failedWith } from "@/shared/client/error-text";
import { DEFAULT_TABLE_CAPACITY, MAX_TABLE_SEATS, MIN_TABLE_SEATS } from "@/shared/domain/enums";
import { MOST_TABLES_AT_ONCE } from "@/shared/domain/schemas/tables";
import { useSaving } from "@/shared/hooks/useSaving";
import { t, tn } from "@/shared/i18n";
import { DialogActions } from "@/shared/ui/DialogActions";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { SmallDialog } from "@/shared/ui/SmallDialog";

/** Says how it went, with the history entry that takes the tables back when it is known. */
type OnAdded = (message: string, changeId: number | null) => void;

const START = { count: "10", capacity: String(DEFAULT_TABLE_CAPACITY.guests) };

interface Limits {
  min: number;
  max: number;
}
const COUNT: Limits = { min: 1, max: MOST_TABLES_AT_ONCE };
const SEATS: Limits = { min: MIN_TABLE_SEATS, max: MAX_TABLE_SEATS };

/** The whole number that was typed, or null when it isn't one of those allowed. */
function numberIn(typed: string, { min, max }: Limits): number | null {
  const value = Number(typed);
  return typed.trim() !== "" && Number.isInteger(value) && value >= min && value <= max ? value : null;
}

async function send(tables: { count: number; capacity: number }, saveId: string): Promise<Parameters<OnAdded>> {
  try {
    const { added, change_id } = await api<{ added: number; change_id: number | null }>("/api/v1/tables/several", {
      method: "POST",
      body: tables,
      saveId,
    });
    return [tn(added, "{n} table added.", "{n} tables added."), change_id];
  } catch (failure) {
    // The answer to an earlier try got lost on the way.
    if (!failedWith(failure, "savedBefore")) throw failure;
    return [t("The tables were added the first time."), null];
  }
}

function NumberField({
  label,
  limits,
  value,
  onChange,
}: {
  label: string;
  limits: Limits;
  value: string;
  onChange: (typed: string) => void;
}) {
  return (
    <label className="form-field">
      <span>{label}</span>
      <input
        type="number"
        inputMode="numeric"
        {...limits}
        step={1}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      <small className="field-hint">{t("From {min} to {max}", { ...limits })}</small>
    </label>
  );
}

/** Adds many tables that are all alike, in one go: "12 tables of 10". */
export function AddTablesDialog({ onAdded, onClose }: { onAdded: OnAdded; onClose: () => void }) {
  const [saveId] = useState(() => crypto.randomUUID());
  const [typed, setTyped] = useState(START);
  const count = numberIn(typed.count, COUNT);
  const capacity = numberIn(typed.capacity, SEATS);
  const { error, saving, submit } = useSaving(async () => {
    if (count === null) throw new Error(t("Fill in a whole number from 1 to {n}.", { n: COUNT.max }));
    if (capacity === null)
      throw new Error(t("A table has {least} to {most} seats", { least: SEATS.min, most: SEATS.max }));
    onAdded(...(await send({ count, capacity }, saveId)));
  });
  const isDirty = () => saving || typed.count !== START.count || typed.capacity !== START.capacity;
  return (
    <SmallDialog title={t("Add several tables")} isDirty={isDirty} onClose={onClose}>
      {(close) => (
        <form className="member-form" noValidate onSubmit={submit}>
          <p className="page-description">
            {t("Tables for guests, all alike, each with the next free number. You can change every one of them after.")}
          </p>
          <div className="two-numbers">
            <NumberField
              label={t("How many tables")}
              limits={COUNT}
              value={typed.count}
              onChange={(value) => setTyped({ ...typed, count: value })}
            />
            <NumberField
              label={t("Seats at each")}
              limits={SEATS}
              value={typed.capacity}
              onChange={(value) => setTyped({ ...typed, capacity: value })}
            />
          </div>
          <p className="field-hint" role="status">
            {count !== null &&
              capacity !== null &&
              tn(count * capacity, "Room for {n} person.", "Room for {n} people.")}
          </p>
          <ErrorMessage error={error} />
          <DialogActions action={t("Add the tables")} saving={saving} onCancel={close} />
        </form>
      )}
    </SmallDialog>
  );
}
