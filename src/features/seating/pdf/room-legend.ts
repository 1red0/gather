/** Under the plan of the room: what its colours, squares and chairs mean, and what doesn't fit in the room. */
import type { RGB } from "pdf-lib";

import { choiceLabel } from "@/features/records/model/choices";
import { t, tn } from "@/shared/i18n";
import { COLORS, hex, paletteColor } from "@/shared/pdf/colors";
import { text } from "@/shared/pdf/draw";
import { MARGIN } from "@/shared/pdf/page";
import type { Pdf } from "@/shared/pdf/pdf";

import { TABLE_TYPE_COLORS } from "../model/room/table-size";
import { tableNumber } from "../model/seating";
import type { RoomOnPaper } from "./room-on-paper";

const SIZE = 8;
const LINE = 13;
/** Two lines of signs, the note and the warning. */
export const LEGEND_HEIGHT = LINE * 4;

/** A sign of the plan and what it says. */
interface Sign {
  words: string;
  fill: RGB;
  stroke: RGB;
  isRound: boolean;
}

/** "1 · Wedding party table": the special tables by number, as the colours alone are lost in black and white. */
const specialTables = ({ tables }: RoomOnPaper): Sign[] =>
  tables.flatMap(({ table }) => {
    const colors = TABLE_TYPE_COLORS[table.table_type];
    if (!colors) return [];
    const words = `${tableNumber(table)} · ${choiceLabel("table_type", table.table_type)}`;
    return [{ words, fill: hex(colors.fill), stroke: hex(colors.stroke), isRound: false }];
  });

function signsOf(plan: RoomOnPaper, step: number): Sign[] {
  const square = { fill: paletteColor("room-floor"), stroke: COLORS.line, isRound: false };
  const chair = { isRound: true, stroke: COLORS.leaf };
  return [
    { ...square, words: t("1 square = {n} m", { n: step }) },
    ...specialTables(plan),
    { ...chair, words: t("Taken chair"), fill: COLORS.leaf },
    { ...chair, words: t("Free chair"), fill: COLORS.white },
  ];
}

function drawSign({ page }: Pdf, { fill, stroke, isRound }: Sign, x: number, y: number): void {
  const style = { color: fill, borderColor: stroke, borderWidth: 0.8 };
  if (isRound) page.drawCircle({ x: x + 4, y: y - 5, size: 3.2, ...style });
  else page.drawRectangle({ x, y: y - 9, width: 8, height: 8, ...style });
}

function drawSigns(pdf: Pdf, signs: Sign[]): void {
  let x = MARGIN;
  for (const sign of signs) {
    const width = 13 + pdf.regular.widthOfTextAtSize(sign.words, SIZE);
    if (x > MARGIN && x + width > pdf.page.getWidth() - MARGIN) {
      x = MARGIN;
      pdf.y -= LINE;
    }
    drawSign(pdf, sign, x, pdf.y);
    text(pdf, sign.words, x + 13, { size: SIZE });
    x += width + 18;
  }
  pdf.y -= LINE;
}

/** "9 tables and 3 items don't fit in the room", or nothing when everything does. */
function outsideText({ tables, features }: RoomOnPaper): string | null {
  const [outTables, outItems] = [tables, features].map((list) => list.filter(({ isOutside }) => isOutside).length);
  const counts = [
    outTables ? tn(outTables, "{n} table", "{n} tables") : null,
    outItems ? tn(outItems, "{n} room item", "{n} room items") : null,
  ].filter((count) => count !== null);
  return counts.length ? t("Out of the room, outlined in red: {items}.", { items: counts.join(", ") }) : null;
}

export function drawLegend(pdf: Pdf, plan: RoomOnPaper, step: number): void {
  drawSigns(pdf, signsOf(plan, step));
  const note = t("Table numbers match the lists on the next pages.");
  text(pdf, note, MARGIN, { size: SIZE, color: COLORS.muted });
  pdf.y -= LINE;
  const warning = outsideText(plan);
  if (warning) text(pdf, warning, MARGIN, { size: SIZE, font: pdf.bold, color: COLORS.coral });
}
