"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";

import { api } from "@/lib/client/api";
import { undoChange } from "@/lib/client/undo";
import { compareWithBudget } from "@/lib/client/wedding-budget";
import { CURRENCIES, FALLBACK_RATE, type Currency } from "@/lib/domain/currency";
import type { WeddingBudget } from "@/lib/domain/schemas";
import { t, tServer } from "@/lib/i18n";

import { PanelTitle } from "./PageTitle";
import { usePlanner } from "./PlannerContext";
import { SmallDialog } from "./SmallDialog";
import { useToast } from "./Toast";
import { useSaving } from "./useSaving";

const PATH = "/api/v1/budget";

/** The wedding's total budget; `settled` once the server has answered, or failed to. */
export function useWeddingBudget() {
  const [budget, setBudget] = useState<WeddingBudget | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadCount, setReloadCount] = useState(0);
  const reload = useCallback(() => setReloadCount((count) => count + 1), []);

  useEffect(() => {
    let cancelled = false;
    api<WeddingBudget>(PATH)
      .then((loaded) => {
        if (cancelled) return;
        setBudget(loaded);
        setError(null);
      })
      .catch(
        (failure) => !cancelled && setError(tServer((failure as Error).message) || t("Could not load the budget.")),
      );
    return () => {
      cancelled = true;
    };
  }, [reloadCount]);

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
  const showToast = useToast();
  const [editing, setEditing] = useState(false);
  const compared = budget && compareWithBudget(budget, total, exchangeRate?.rate ?? FALLBACK_RATE.rate);
  if (!compared && !canEdit && !error) return null;

  async function save(next: WeddingBudget) {
    const { change_id } = await api<{ change_id: number | null }>(PATH, { method: "PUT", body: next });
    setEditing(false);
    reload();
    const undo = async () => {
      try {
        await undoChange(change_id!);
        reload();
        showToast(t("Change undone."));
      } catch (failure) {
        showToast(tServer((failure as Error).message), true);
      }
    };
    showToast(
      next.amount === null ? t("Budget removed.") : t("Budget saved."),
      false,
      change_id === null ? undefined : { label: t("Undo"), onClick: undo },
    );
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
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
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
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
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
