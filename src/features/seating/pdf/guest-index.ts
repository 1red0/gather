/** Every seated guest by last name, with their table: for finding a seat at the door. */
import { childrenOf, tableNumber } from "../model/seating";
import type { Guest } from "@/shared/domain/records";
import { locale, t, tn } from "@/shared/i18n";
import { COLORS } from "@/shared/pdf/colors";
import { columnLeft, columnSpace, endColumns, nextColumn, startColumns, takeRoom } from "@/shared/pdf/columns";
import { line, text, textRight } from "@/shared/pdf/draw";
import type { Pdf } from "@/shared/pdf/pdf";
import { clean, wrapText } from "@/shared/pdf/words";

import type { SeatedTable } from "../model/seated";

const SIZE = 8.5;
const LINE = 11;

/** "Dobre, Ana Maria": a list at the door goes by the last name. */
function lastNameFirst(name: string): string {
  const words = clean(name).split(" ");
  const last = words.pop() ?? "";
  return words.length ? `${last}, ${words.join(" ")}` : last;
}

/** With the children who come along: they have no name on the list. */
function entryOf(guest: Guest): string {
  const children = childrenOf(guest);
  const name = lastNameFirst(guest.name);
  return children ? `${name} + ${tn(children, "{n} child", "{n} children")}` : name;
}

function entriesByName(seated: SeatedTable[]) {
  const collator = new Intl.Collator(locale());
  return seated
    .flatMap(({ table, guests }) =>
      guests.map((guest) => ({ name: entryOf(guest), table: t("Table {id}", { id: tableNumber(table) }) })),
    )
    .sort((a, b) => collator.compare(a.name, b.name));
}

export function drawGuestIndex(pdf: Pdf, seated: SeatedTable[]): void {
  const columns = startColumns(pdf, { count: 3, gap: 16, balanced: false });
  for (const { name, table } of entriesByName(seated)) {
    const lines = wrapText(name, pdf.regular, SIZE, columns.width - pdf.bold.widthOfTextAtSize(table, SIZE) - 12);
    const height = lines.length * LINE + 6;
    if (height > columnSpace(columns)) nextColumn(pdf, columns);
    const top = takeRoom(columns, height);
    const left = columnLeft(columns);
    const right = left + columns.width;
    lines.forEach((words, index) => text(pdf, words, left, { size: SIZE, top: top - 3 - index * LINE }));
    textRight(pdf, table, right, { size: SIZE, font: pdf.bold, color: COLORS.forest, top: top - 3 });
    line(pdf, { left, right, y: top - height, thickness: 0.4 });
  }
  endColumns(pdf, columns);
}
