"use client";

import { useRef, useState, type Ref } from "react";

import { CURRENCIES, type Currency } from "@/shared/domain/currency";
import type { WeddingBudget } from "@/shared/domain/schemas/event";
import { useSaving } from "@/shared/hooks/useSaving";
import { t } from "@/shared/i18n";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { SmallDialog } from "@/shared/ui/SmallDialog";

interface Typed {
  amount: string;
  currency: Currency;
}

function BudgetFields({
  typed,
  invalid,
  inputRef,
  onChange,
}: {
  typed: Typed;
  invalid: boolean;
  inputRef: Ref<HTMLInputElement>;
  onChange: (typed: Typed) => void;
}) {
  return (
    <div className="budget-fields">
      <label className={`form-field${invalid ? " is-invalid" : ""}`}>
        <span>{t("Amount")}</span>
        <input
          ref={inputRef}
          name="amount"
          type="number"
          inputMode="decimal"
          min={0.01}
          step="0.01"
          value={typed.amount}
          aria-invalid={invalid || undefined}
          onChange={(event) => onChange({ ...typed, amount: event.target.value })}
        />
      </label>
      <label className="form-field">
        <span>{t("Currency")}</span>
        <select
          name="currency"
          value={typed.currency}
          onChange={(event) => onChange({ ...typed, currency: event.target.value as Currency })}
        >
          {CURRENCIES.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

/** Sets or removes the wedding's total budget. */
export function BudgetDialog({
  budget,
  onSave,
  onClose,
}: {
  budget: WeddingBudget;
  onSave: (budget: WeddingBudget) => Promise<void>;
  onClose: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const start: Typed = { amount: budget.amount === null ? "" : String(budget.amount), currency: budget.currency };
  const [typed, setTyped] = useState(start);
  const { amount, currency } = typed;
  const changed = amount !== start.amount || currency !== start.currency;
  const { error, saving, submit } = useSaving(async () => {
    // A number field also reads as empty while what is in it isn't a number.
    if (amount === "" && !inputRef.current?.validity.badInput) return onSave({ amount: null, currency });
    if (!(Number(amount) > 0)) throw new Error(t("Fill in an amount more than 0."));
    return onSave({ amount: Number(amount), currency });
  });

  return (
    <SmallDialog title={t("Total budget")} isDirty={() => saving || changed} onClose={onClose}>
      {(close) => (
        <form className="member-form" noValidate onSubmit={submit}>
          <BudgetFields typed={typed} invalid={error !== null} inputRef={inputRef} onChange={setTyped} />
          <p className="field-hint">
            {t("The most you want to spend on the whole wedding. Leave it empty to have no budget.")}
          </p>
          <ErrorMessage error={error} />
          <div className="link-dialog-actions">
            <button className="button button-secondary" type="button" onClick={close}>
              {t("Cancel")}
            </button>
            <button className="button button-primary" type="submit" disabled={saving || !changed} aria-busy={saving}>
              {t("Save")}
            </button>
          </div>
        </form>
      )}
    </SmallDialog>
  );
}
