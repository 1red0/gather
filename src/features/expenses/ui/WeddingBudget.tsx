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

type Compared = NonNullable<ReturnType<typeof compareWithBudget>>;

/** How the total stands against the budget, or what the panel is for while there is none. */
function BudgetSoFar({ compared, total }: { compared: Compared | null; total: number }) {
  if (compared) return <BudgetFigures compared={compared} total={total} />;
  return (
    <p className="panel-empty">
      {t("Set how much you want to spend in all. You will see here how much is left, or how far over you are.")}
    </p>
  );
}

const EditButton = ({ isSet, onClick }: { isSet: boolean; onClick: () => void }) => (
  <button className="button button-secondary" type="button" onClick={onClick}>
    {isSet ? t("Change the budget") : t("Set the budget")}
  </button>
);

/** Changes the budget in a dialog, and says so with a way back. */
function EditBudget({ budget, reload, onClose }: { budget: WeddingBudget; reload: () => void; onClose: () => void }) {
  const sayUndo = useUndoChange(reload);
  async function save(next: WeddingBudget) {
    const { change_id } = await api<{ change_id: number | null }>(BUDGET_PATH, { method: "PUT", body: next });
    onClose();
    reload();
    sayUndo(next.amount === null ? t("Budget removed.") : t("Budget saved."), change_id);
  }

  return <BudgetDialog budget={budget} onSave={save} onClose={onClose} />;
}

/** How the total stands against the budget; null while there is none. */
function useCompared(budget: WeddingBudget | null, total: number) {
  const { exchangeRate } = usePlanner();
  return budget && compareWithBudget(budget, total, exchangeRate?.rate ?? FALLBACK_RATE.rate);
}

/** The budget page's panel for the wedding's total budget. */
export function WeddingBudgetPanel({ budget, error, reload, total }: LoadedBudget & { total: number }) {
  const { canEdit } = usePlanner();
  const compared = useCompared(budget, total);
  const [editing, setEditing] = useState(false);
  if (!compared && !canEdit && !error) return null;

  return (
    <section className="insight-panel budget-panel">
      <PanelHeading
        eyebrow={t("WHAT YOU PLANNED")}
        icon="balance"
        title={t("Total budget")}
        aside={canEdit && budget && <EditButton isSet={compared !== null} onClick={() => setEditing(true)} />}
      />
      <ErrorMessage error={error} onRetry={reload} />
      {budget && <BudgetSoFar compared={compared} total={total} />}
      {editing && budget && <EditBudget budget={budget} reload={reload} onClose={() => setEditing(false)} />}
    </section>
  );
}
