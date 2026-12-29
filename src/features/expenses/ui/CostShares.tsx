"use client";

import { CostShare } from "@/shared/appearance/Look";
import { t } from "@/shared/i18n";
import { NavIcon } from "@/shared/ui/Icons";
import { usePlanner } from "@/shared/ui/PlannerContext";

import type { ExpenseReport } from "../model/expense-report";
import type { ExpenseCategory } from "../model/priced-items";

/** Sidebar icon of each budget category, so the same drawing marks it everywhere. */
export const CATEGORY_ICON: Record<ExpenseCategory, string> = {
  Venue: "venues",
  Attire: "attire",
  Decor: "decor",
  Entertainment: "entertainment",
  "Photo + video": "photo",
  Other: "other",
};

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
