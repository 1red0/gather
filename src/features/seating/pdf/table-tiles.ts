/** Every table as a small tile (its colour, title and seats taken), four to a row, for the first page. */
import { TABLE_TYPE_COLORS } from "../model/room/table-size";
import { seatsFor } from "../model/seating";
import { compareTables } from "@/shared/domain/enums";
import type { SeatingTable } from "@/shared/domain/records";
import { t } from "@/shared/i18n";
import { COLORS, hex } from "@/shared/pdf/colors";
import { softBox, text } from "@/shared/pdf/draw";
import { CONTENT_WIDTH, MARGIN } from "@/shared/pdf/page";
import { ensure, type Pdf } from "@/shared/pdf/pdf";
import { wrapText } from "@/shared/pdf/words";
import { itemAt } from "@/shared/item-at";

import { titleOf, type SeatedTable } from "../model/seated";

const COLUMNS = 4;
const GAP = 8;
const HEIGHT = 34;
const WIDTH = (CONTENT_WIDTH - GAP * (COLUMNS - 1)) / COLUMNS;

function drawTile(pdf: Pdf, table: SeatingTable, taken: number, x: number): void {
  const { capacity } = table;
  const special = TABLE_TYPE_COLORS[table.table_type];
  softBox(pdf, { x, top: pdf.y, width: WIDTH, height: HEIGHT });
  const color = special ? hex(special.stroke) : COLORS.forest;
  pdf.page.drawRectangle({ x, y: pdf.y - HEIGHT, width: 3, height: HEIGHT, color });
  const title = itemAt(wrapText(titleOf(table), pdf.bold, 8.5, WIDTH - 16), 0);
  text(pdf, title, x + 9, { size: 8.5, font: pdf.bold, top: pdf.y - 7 });
  text(pdf, t("{taken}/{capacity} seats taken", { taken, capacity }), x + 9, {
    size: 7.5,
    color: taken > capacity ? COLORS.coral : COLORS.muted,
    top: pdf.y - 21,
  });
}

export function drawTableTiles(pdf: Pdf, tables: SeatingTable[], seated: SeatedTable[]): void {
  const taken = new Map(seated.map(({ table, guests }) => [table.id, seatsFor(guests)]));
  const sorted = [...tables].sort(compareTables);
  for (let first = 0; first < sorted.length; first += COLUMNS) {
    ensure(pdf, HEIGHT);
    sorted
      .slice(first, first + COLUMNS)
      .forEach((table, column) => drawTile(pdf, table, taken.get(table.id) ?? 0, MARGIN + column * (WIDTH + GAP)));
    pdf.y -= HEIGHT + GAP;
  }
}
