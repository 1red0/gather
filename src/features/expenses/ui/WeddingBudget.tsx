"use client";

import { useState, type CSSProperties } from "react";

import { api } from "@/shared/client/api";
import { FALLBACK_RATE } from "@/shared/domain/currency";
import type { WeddingBudget } from "@/shared/domain/schemas/event";
import { useUndoChange } from "@/shared/hooks/useUndo";
import { t } from "@/shared/i18n";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { PanelHeading } from "@/shared/ui/Panel";
import { usePlanner } from "@/shared/ui/PlannerContext";

import { BUDGET_PATH, type LoadedBudget } from "../hooks/useWeddingBudget";
import { compareWithBudget, type BudgetComparison } from "../model/wedding-budget";
import { BudgetDialog } from "./BudgetDialog";

/** The budget, the costs, and what is left or how far over they are. */
function BudgetFigures({ compared, total }: { compared: BudgetComparison; total: number }) {
  const { formatMoney } = usePlanner();
  const isOver = compared.over > 0;
  return (
    <>
      <div className={`cost-track${isOver ? " is-over" : ""}`} aria-hidden="true">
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
          <dt>{isOver ? t("Over budget") : t("Left in the budget")}</dt>
          <dd className={isOver ? "is-over" : undefined}>{formatMoney(compared.over || compared.left)}</dd>
        </div>
      </dl>
    </>
  );
}

/** The budget page's panel for the wedding's total budget. */
export function WeddingBudgetPanel({ budget, error, reload, total }: LoadedBudget & { total: number }) {
  const { canEdit, exchangeRate } = usePlanner();
  const sayUndo = useUndoChange(reload);
  const [editing, setEditing] = useState(false);
  const compared = budget && compareWithBudget(budget, total, exchangeRate?.rate ?? FALLBACK_RATE.rate);
  if (!compared && !canEdit && !error) return null;

  async function save(next: WeddingBudget) {
    const { change_id } = await api<{ change_id: number | null }>(BUDGET_PATH, { method: "PUT", body: next });
    setEditing(false);
    reload();
    sayUndo(next.amount === null ? t("Budget removed.") : t("Budget saved."), change_id);
  }

  return (
    <section className="insight-panel budget-panel">
      <PanelHeading
        eyebrow={t("WHAT YOU PLANNED")}
        icon="balance"
        title={t("Total budget")}
        aside={
          canEdit &&
          budget && (
            <button className="button button-secondary" type="button" onClick={() => setEditing(true)}>
              {compared ? t("Change the budget") : t("Set the budget")}
            </button>
          )
        }
      />
      <ErrorMessage error={error} onRetry={reload} />
      {compared && <BudgetFigures compared={compared} total={total} />}
      {budget && !compared && (
        <p className="panel-empty">
          {t("Set how much you want to spend in all. You will see here how much is left, or how far over you are.")}
        </p>
      )}
      {editing && budget && <BudgetDialog budget={budget} onSave={save} onClose={() => setEditing(false)} />}
    </section>
  );
}
