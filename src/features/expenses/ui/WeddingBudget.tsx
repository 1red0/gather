"use client";

import { useRef, useState, type CSSProperties } from "react";

import { api } from "@/shared/client/api";
import { compareWithBudget } from "../model/wedding-budget";
import { CURRENCIES, FALLBACK_RATE, type Currency } from "@/shared/domain/currency";
import type { WeddingBudget } from "@/shared/domain/schemas";
import { t } from "@/shared/i18n";

import { PanelTitle } from "@/shared/ui/PageTitle";
import { usePlanner } from "@/shared/ui/PlannerContext";
import { SmallDialog } from "@/shared/ui/SmallDialog";
import { useSaving } from "@/shared/hooks/useSaving";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { useLoaded } from "@/shared/hooks/useLoaded";
import { useUndoChange } from "@/shared/hooks/useUndo";

const PATH = "/api/v1/budget";

/** The wedding's total budget; `settled` once the server has answered, or failed to. */
export function useWeddingBudget() {
  const { data: budget, error, reload } = useLoaded<WeddingBudget>(PATH, t("Could not load the budget."));
  return { budget, error, settled: budget !== null || error !== null, reload };
}

/** The budget page's panel: the budget, the costs, and what is left or how far over they are. */
export function WeddingBudgetPanel({
  budget,
  error,
  reload,
  total,
}: Omit<ReturnType<typeof useWeddingBudget>, "settled"> & { total: number }) {
  const { canEdit, exchangeRate, formatMoney } = usePlanner();
  const sayUndo = useUndoChange(reload);
  const [editing, setEditing] = useState(false);
  const compared = budget && compareWithBudget(budget, total, exchangeRate?.rate ?? FALLBACK_RATE.rate);
  if (!compared && !canEdit && !error) return null;

  async function save(next: WeddingBudget) {
    const { change_id } = await api<{ change_id: number | null }>(PATH, { method: "PUT", body: next });
    setEditing(false);
    reload();
    sayUndo(next.amount === null ? t("Budget removed.") : t("Budget saved."), change_id);
  }

  return (
    <section className="insight-panel budget-panel">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">{t("WHAT YOU PLANNED")}</p>
          <PanelTitle icon="balance">{t("Total budget")}</PanelTitle>
        </div>
        {canEdit && budget && (
          <button className="button button-secondary" type="button" onClick={() => setEditing(true)}>
            {compared ? t("Change the budget") : t("Set the budget")}
          </button>
        )}
      </div>
      <ErrorMessage error={error} onRetry={reload} />
      {compared && (
        <>
          <div className={`cost-track${compared.over > 0 ? " is-over" : ""}`} aria-hidden="true">
            <span style={{ "--bar-width": `${compared.percent}%` } as CSSProperties} />
          </div>
          <dl className="storage-figures">
            <div>
              <dt>{t("Budget")}</dt>
              <dd>{formatMoney(compared.limit)}</dd>
            </div>
            <div>
              <dt>{t("Estimated total")}</dt>
              <dd>{formatMoney(total)}</dd>
            </div>
            <div>
              <dt>{compared.over > 0 ? t("Over budget") : t("Left in the budget")}</dt>
              <dd className={compared.over > 0 ? "is-over" : undefined}>
                {formatMoney(compared.over || compared.left)}
              </dd>
            </div>
          </dl>
        </>
      )}
      {budget && !compared && (
        <p className="panel-empty">
          {t("Set how much you want to spend in all. You will see here how much is left, or how far over you are.")}
        </p>
      )}
      {editing && budget && <BudgetDialog budget={budget} onSave={save} onClose={() => setEditing(false)} />}
    </section>
  );
}

function BudgetDialog({
  budget,
  onSave,
  onClose,
}: {
  budget: WeddingBudget;
  onSave: (budget: WeddingBudget) => Promise<void>;
  onClose: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const start = budget.amount === null ? "" : String(budget.amount);
  const [typed, setTyped] = useState(start);
  const [currency, setCurrency] = useState<Currency>(budget.currency);
  const changed = typed !== start || currency !== budget.currency;
  const { error, saving, submit } = useSaving(async () => {
    // A number field also reads as empty while what is in it isn't a number.
    if (typed === "" && !inputRef.current?.validity.badInput) return onSave({ amount: null, currency });
    if (!(Number(typed) > 0)) throw new Error(t("Fill in an amount more than 0."));
    return onSave({ amount: Number(typed), currency });
  });

  return (
    <SmallDialog title={t("Total budget")} isDirty={() => saving || changed} onClose={onClose}>
      {(close) => (
        <form className="member-form" noValidate onSubmit={submit}>
          <div className="budget-fields">
            <label className={`form-field${error ? " is-invalid" : ""}`}>
              <span>{t("Amount")}</span>
              <input
                ref={inputRef}
                name="amount"
                type="number"
                inputMode="decimal"
                min={0.01}
                step="0.01"
                value={typed}
                aria-invalid={error !== null || undefined}
                onChange={(event) => setTyped(event.target.value)}
              />
            </label>
            <label className="form-field">
              <span>{t("Currency")}</span>
              <select
                name="currency"
                value={currency}
                onChange={(event) => setCurrency(event.target.value as Currency)}
              >
                {CURRENCIES.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </label>
          </div>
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

/** The dashboard's line under the estimated total; nothing without a budget. */
export function BudgetLine({ total }: { total: number }) {
  const { exchangeRate, formatMoney } = usePlanner();
  const { budget } = useWeddingBudget();
  if (!budget || (budget.currency === "EUR" && !exchangeRate)) return null;
  const compared = compareWithBudget(budget, total, exchangeRate?.rate ?? FALLBACK_RATE.rate);
  if (!compared) return null;
  return compared.over > 0 ? (
    <span className="budget-line is-over">{t("Over budget by {amount}", { amount: formatMoney(compared.over) })}</span>
  ) : (
    <span className="budget-line">{t("{amount} left in the budget", { amount: formatMoney(compared.left) })}</span>
  );
}
