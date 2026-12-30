"use client";

import { useState } from "react";

import { amountProblem, readAmount, typedAmount } from "@/shared/client/money";
import type { WeddingBudget } from "@/shared/domain/schemas/event";
import { useSaving } from "@/shared/hooks/useSaving";
import { t } from "@/shared/i18n";
import { DialogActions } from "@/shared/ui/DialogActions";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { SmallDialog } from "@/shared/ui/SmallDialog";

import { AmountFields, type AmountTyped } from "./AmountFields";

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
  const start: AmountTyped = { amount: typedAmount(budget.amount), currency: budget.currency };
  const [typed, setTyped] = useState(start);
  const { amount, currency } = typed;
  const changed = amount !== start.amount || currency !== start.currency;
  const { error, saving, submit } = useSaving(async () => {
    const problem = amountProblem(amount, true);
    if (problem) throw new Error(problem);
    return onSave({ amount: readAmount(amount), currency });
  });

  return (
    <SmallDialog title={t("Total budget")} isDirty={() => saving || changed} onClose={onClose}>
      {(close) => (
        <form className="member-form" noValidate onSubmit={submit}>
          <AmountFields typed={typed} invalid={error !== null} onChange={setTyped} />
          <p className="field-hint">
            {t("The most you want to spend on the whole wedding. Leave it empty to have no budget.")}
          </p>
          <ErrorMessage error={error} />
          <DialogActions action={t("Save")} saving={saving} disabled={!changed} onCancel={close} />
        </form>
      )}
    </SmallDialog>
  );
}
