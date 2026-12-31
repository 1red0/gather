/** The budget's costs: per category, what is owed on each item, and how each was worked out. */
import { formatDate } from "@/shared/client/format";
import { formatAmount } from "@/shared/client/money";
import { t } from "@/shared/i18n";
import { clean } from "@/shared/pdf/words";
import { itemAt } from "@/shared/item-at";

import { confirmedText } from "../model/guests-counted";
import { inBoth, mainAmount, money, moneyOr, type ExpensesPdfInput, type Figures, type Printed } from "./figures";
import type { MoneyTable, TableRow } from "./money-table";

type PaymentLine = Figures["payments"]["lines"][number];

/** "Entertainment · Band" */
const categoryOf = ({
  category,
  subcategory,
}: {
  category: string;
  subcategory?: string | null | undefined;
}): string => (subcategory ? `${t(category)} · ${clean(subcategory)}` : t(category));

export function categoriesTable(input: ExpensesPdfInput): MoneyTable {
  const { total, categories } = input.report;
  const share = (amount: number) => (total > 0 ? `${Math.round((amount / total) * 100)}%` : "—");
  return {
    eyebrow: t("BY CATEGORY"),
    title: t("Cost breakdown"),
    columns: [
      { header: t("Category"), width: 0.5 },
      { header: t("Share"), width: 0.15, align: "right" },
      { header: t("Estimate"), width: 0.35, align: "right", oneLine: true },
    ],
    rows: [
      ...categories.map(({ name, amount }, index) => ({
        cells: [t(name), share(amount), money(amount, itemAt(input.inOther.report.categories, index).amount)],
      })),
      { cells: [t("Total"), share(total), inBoth(input, ({ report }) => report.total)], bold: true },
    ],
  };
}

/** "Partly paid · 12 May 2027", or that it is paid. */
function nextDue({ status, due_date, dues }: PaymentLine): string {
  if (status === "paid") return t("Paid");
  const next = dues[0];
  // An instalment is less than what is left, which has a column of its own.
  const own = next?.planned != null && next.own ? ` (${formatAmount(next.own.amount, next.own.currency)})` : "";
  const date = due_date ? `${formatDate(due_date)}${own}` : t("No date");
  return status === "partial" ? `${t("Partly paid")} · ${date}` : date;
}

const confirmedNote = ({ confirmed_so_far: count }: PaymentLine): string[] =>
  count === null ? [] : [confirmedText(count)];

const paidAboveText = (line: PaymentLine, other: PaymentLine, printed: Printed): string[] =>
  line.above > 0 ? [t("{amount} above the cost", { amount: mainAmount(money(line.above, other.above), printed) })] : [];

function paymentRow(line: PaymentLine, input: ExpensesPdfInput): TableRow {
  const otherLines = input.inOther.payments.lines;
  // Matched by item: a rounded cent can settle an item in one currency only, and settled items sort last.
  const other = otherLines.find(({ resource, id }) => resource === line.resource && id === line.id) ?? line;
  return {
    cells: [
      [clean(line.item), ...line.rates, ...confirmedNote(line), ...paidAboveText(line, other, input)].join(" · "),
      categoryOf(line),
      nextDue(line),
      moneyOr(line.cost, other.cost, t("Not priced")),
      money(line.paid, other.paid),
      moneyOr(line.remaining, other.remaining, "—"),
    ],
    muted: line.status === "paid",
  };
}

function paymentRows(input: ExpensesPdfInput): TableRow[] {
  const { lines } = input.payments;
  if (!lines.length) return [];
  const totals = [
    inBoth(input, ({ report }) => report.total),
    inBoth(input, ({ payments }) => payments.totalPaid),
    inBoth(input, ({ payments }) => payments.totalRemaining),
  ];
  return [...lines.map((line) => paymentRow(line, input)), { cells: [t("Total"), "", "", ...totals], bold: true }];
}

export const paymentsTable = (input: ExpensesPdfInput): MoneyTable => ({
  eyebrow: t("WHAT IS OWED"),
  title: t("Payments"),
  columns: [
    { header: t("Item"), width: 0.23 },
    { header: t("Category"), width: 0.15 },
    { header: t("Next due"), width: 0.14 },
    { header: t("Cost"), width: 0.16, align: "right" },
    { header: t("Paid"), width: 0.16, align: "right" },
    { header: t("Remaining"), width: 0.16, align: "right" },
  ],
  rows: paymentRows(input),
  empty: t("No vendors or items yet."),
});

function detailRows(input: ExpensesPdfInput): TableRow[] {
  const { rows } = input.report;
  if (!rows.length) return [];
  return [
    ...rows.map((row, index) => ({
      cells: [
        categoryOf(row),
        clean(row.item),
        clean(row.basis),
        moneyOr(row.amount, itemAt(input.inOther.report.rows, index).amount, t("Not priced")),
      ],
      muted: row.amount == null,
    })),
    { cells: [t("Total"), "", "", inBoth(input, ({ report }) => report.total)], bold: true },
  ];
}

export const detailsTable = (input: ExpensesPdfInput): MoneyTable => ({
  eyebrow: t("ITEMIZED"),
  title: t("Cost details"),
  columns: [
    { header: t("Category"), width: 0.15 },
    { header: t("Item"), width: 0.31 },
    { header: t("Calculation"), width: 0.36 },
    { header: t("Estimate"), width: 0.18, align: "right" },
  ],
  rows: detailRows(input),
  empty: t("No priced items yet. Add prices to attire, decor, entertainment, or photo + video records."),
});
