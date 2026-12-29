"use client";

import { sortItems } from "@/shared/client/sort";
import { t, tn } from "@/shared/i18n";
import { PanelHeading } from "@/shared/ui/Panel";
import { useSort } from "@/shared/ui/Sortable";
import { SortableTable } from "@/shared/ui/SortableTable";

import type { ExpenseRow } from "../model/expense-report";
import { Money } from "./Money";

const COLUMNS = ["category", "item", "basis", "amount"] as const;
type Column = (typeof COLUMNS)[number];

const sortValue = (row: ExpenseRow, column: Column) =>
  column === "category" ? `${t(row.category)} ${row.subcategory ?? ""}` : row[column];

function CostRow({ row }: { row: ExpenseRow }) {
  return (
    <tr>
      <td data-label={t("Category")}>
        {t(row.category)}
        {row.subcategory && <small className="cell-muted"> · {row.subcategory}</small>}
      </td>
      <td data-label={t("Item")}>{row.item}</td>
      <td data-label={t("Calculation")}>{row.basis}</td>
      <td data-label={t("Estimate")} className="amount-cell">
        <Money amount={row.amount} />
      </td>
    </tr>
  );
}

/** Every line of the estimate and how it was worked out. */
export function CostDetails({ rows }: { rows: ExpenseRow[] }) {
  const sorting = useSort();
  const labels: Record<Column, string> = {
    category: t("Category"),
    item: t("Item"),
    basis: t("Calculation"),
    amount: t("Estimate"),
  };
  const priced = rows.filter((row) => row.amount != null).length;
  return (
    <section className="insight-panel expense-lines">
      <PanelHeading
        eyebrow={t("ITEMIZED")}
        icon="other"
        title={t("Cost details")}
        aside={<span>{tn(priced, "{n} priced line item", "{n} priced line items")}</span>}
      />
      <SortableTable
        columns={COLUMNS.map((column) => [column, labels[column]] as const)}
        sorting={sorting}
        empty={t("No priced items yet. Add prices to attire, decor, entertainment, or photo + video records.")}
      >
        {sortItems(rows, sorting.sort, (row, column) => sortValue(row, column as Column)).map((row, index) => (
          <CostRow key={`${row.category}-${index}`} row={row} />
        ))}
      </SortableTable>
    </section>
  );
}
