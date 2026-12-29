"use client";

import { CostShare } from "@/shared/appearance/Look";
import { t } from "@/shared/i18n";
import { CATEGORY_ICON } from "@/shared/ui/icon-names";
import { NavIcon } from "@/shared/ui/Icons";
import { usePlanner } from "@/shared/ui/PlannerContext";

import type { ExpenseReport } from "../model/expense-report";

/** Each category's cost, with a bar measured against the biggest one. */
export function CostShares({
  categories,
  className,
}: {
  categories: ExpenseReport["categories"];
  /** The class of each row. */
  className: string;
}) {
  const { formatMoney } = usePlanner();
  const biggest = Math.max(1, ...categories.map((category) => category.amount));
  return categories.map((category, index) => (
    <div className={className} key={category.name}>
      <div className="cost-label">
        <span>
          <NavIcon name={CATEGORY_ICON[category.name]} />
          {t(category.name)}
        </span>
        <strong>{formatMoney(category.amount)}</strong>
      </div>
      <CostShare percent={(category.amount / biggest) * 100} kind={index} />
    </div>
  ));
}
