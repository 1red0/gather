/** A table with amounts in both currencies. */
import type { Pdf } from "@/shared/pdf/pdf";
import { drawTable, type Table, type TableRow as PrintedRow } from "@/shared/pdf/table";

import { mainAmount, otherAmount, type Money, type Printed } from "./figures";

export interface TableRow extends Omit<PrintedRow, "cells"> {
  cells: Array<string | Money>;
}
export type MoneyTable = Table<TableRow>;

/** The chosen currency's amount large, the other one's under it or beside it. */
export function drawMoneyTable(pdf: Pdf, table: MoneyTable, printed: Printed): void {
  const rows = table.rows.map((row) => ({
    ...row,
    cells: row.cells.map((cell) =>
      typeof cell === "string" ? cell : { main: mainAmount(cell, printed), other: otherAmount(cell, printed) },
    ),
  }));
  drawTable(pdf, { ...table, rows });
}
