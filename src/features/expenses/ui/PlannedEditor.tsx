"use client";

import { formatAmount, knownAmount } from "@/shared/client/money";
import type { Currency } from "@/shared/domain/currency";
import { MAX_PLANNED_PAYMENTS } from "@/shared/domain/price";
import { t } from "@/shared/i18n";
import { AmountInput, AmountRead } from "@/shared/ui/AmountInput";
import { DateInput } from "@/shared/ui/DateInput";

import { newPlanned, type PlannedDraft } from "../model/planned-drafts";

/** One instalment: when, how much, a note, and a button once it is paid. */
function PlannedRow({
  planned,
  n,
  currency,
  onChange,
  onPaid,
  onRemove,
}: {
  planned: PlannedDraft;
  /** Its place in the list, from 1. */
  n: number;
  currency: Currency;
  onChange: (change: Partial<PlannedDraft>) => void;
  onPaid: () => void;
  onRemove: () => void;
}) {
  return (
    <li className="payment-row is-planned">
      <DateInput
        className="payment-date"
        aria-label={t("Instalment {n}: date", { n })}
        required
        value={planned.due_on}
        onChange={(due_on) => onChange({ due_on })}
      />
      <AmountInput
        className="payment-amount"
        aria-label={t("Instalment {n}: amount ({currency})", { n, currency })}
        placeholder={currency}
        required
        aboveZero
        value={planned.amount}
        onChange={(amount) => onChange({ amount })}
      />
      <input
        type="text"
        className="payment-note"
        aria-label={t("Instalment {n}: note", { n })}
        placeholder={t("Note, e.g. second instalment")}
        maxLength={200}
        value={planned.note}
        onChange={(event) => onChange({ note: event.target.value })}
      />
      <>
        <button
          type="button"
          className="button button-secondary payment-paid"
          aria-label={t("Instalment {n}: I paid it", { n })}
          onClick={onPaid}
        >
          {t("I paid")}
        </button>
        <button
          type="button"
          className="icon-button payment-remove"
          aria-label={t("Remove instalment {n}", { n })}
          onClick={onRemove}
        >
          ×
        </button>
        <AmountRead typed={planned.amount} currency={currency} aboveZero />
      </>
    </li>
  );
}

/** The instalments agreed on that aren't paid yet. One that is paid moves to the payments. */
export function PlannedEditor({
  planned,
  onChange,
  onPaid,
  currency,
  priced,
  label,
  hint,
}: {
  planned: PlannedDraft[];
  onChange: (planned: PlannedDraft[]) => void;
  onPaid: (paid: PlannedDraft) => void;
  currency: Currency;
  /** Whether the item has a price above 0: without one, nothing can be planned. */
  priced: boolean;
  label: string;
  hint?: string | undefined;
}) {
  const total = planned.reduce((sum, { amount }) => sum + (knownAmount(amount) ?? 0), 0);
  return (
    <div className="form-field is-wide payments-editor" role="group" aria-labelledby="planned-label">
      <span id="planned-label">{label}</span>
      {planned.length > 0 && (
        <ol className="payment-rows">
          {planned.map((one, index) => (
            <PlannedRow
              key={one.key}
              planned={one}
              n={index + 1}
              currency={currency}
              onChange={(change) => onChange(planned.map((other) => (other === one ? { ...other, ...change } : other)))}
              onPaid={() => onPaid(one)}
              onRemove={() => onChange(planned.filter((other) => other !== one))}
            />
          ))}
        </ol>
      )}
      <div className="payment-actions">
        <button
          type="button"
          className="button button-secondary"
          disabled={!priced || planned.length >= MAX_PLANNED_PAYMENTS}
          onClick={() => onChange([...planned, newPlanned()])}
        >
          + {t("Plan an instalment")}
        </button>
        {total > 0 && <small>{t("Planned: {amount}", { amount: formatAmount(total, currency) })}</small>}
      </div>
      {hint && <small className="field-hint">{hint}</small>}
    </div>
  );
}
