/** A table on the room plan: its chairs, the taken ones filled, its number and how many sit at it. */
import type { RGB } from "pdf-lib";

import { liesLevel } from "../model/room/labels";
import { chairOffsets, tableSize, TABLE_TYPE_COLORS } from "../model/room/table-size";
import { placePoint } from "../model/room/geometry";
import { type Point } from "../model/room/types";
import { tableNumber } from "../model/seating";
import type { SeatingTable } from "@/shared/domain/records";
import { COLORS, hex, paletteColor } from "@/shared/pdf/colors";
import { textCentered } from "@/shared/pdf/draw";
import type { Pdf } from "@/shared/pdf/pdf";

import { drawTurnedBox, onPage, type RoomView } from "./room-view";

/** A table, where its middle is in the room (in metres), and how many of its seats are taken. */
export interface PlacedTable {
  table: SeatingTable;
  at: Point;
  taken: number;
  /** Whether it stands out of the room. */
  isOutside: boolean;
}

function drawChairs(pdf: Pdf, view: RoomView, { table, at, taken }: PlacedTable): void {
  chairOffsets(table).forEach((offset, index) => {
    const filled = index < taken;
    pdf.page.drawCircle({
      ...onPage(view, placePoint(at, offset, table.plan_rotation ?? 0)),
      size: Math.max(1, 0.21 * view.scale),
      color: filled ? COLORS.leaf : COLORS.white,
      borderColor: filled ? COLORS.leaf : paletteColor("room-chair-line"),
      borderWidth: 0.5,
    });
  });
}

/** What is written on a table, and where. */
interface TableLabel {
  number: string;
  count: string;
  /** More guests than seats. */
  over: boolean;
  center: Point;
  color: RGB;
}

/** The number in the middle, with the seats under it where they fit and can be read. */
function labelRound(pdf: Pdf, { number, count, over, center, color }: TableLabel, diameter: number): void {
  const withCount = diameter >= 24;
  const size = Math.max(6, Math.min(11, diameter * (withCount ? 0.36 : 0.5)));
  const small = size * 0.62;
  // Digits are about 0.72 em tall: a lone number centres with its top 0.64 em above the middle.
  const block = withCount ? size + small + 1 : size * 1.28;
  const top = center.y + block / 2;
  textCentered(pdf, number, center.x, { size, font: pdf.bold, color, top });
  if (!withCount) return;
  textCentered(pdf, count, center.x, {
    size: small,
    color: over ? COLORS.coral : COLORS.muted,
    top: top - size - 1,
  });
}

/** The number and the seats beside each other, or the number alone on a small one. */
function labelLong(
  pdf: Pdf,
  { number, count, center, color }: TableLabel,
  { width, depth }: { width: number; depth: number },
): void {
  const size = Math.max(6, Math.min(10, depth * 0.6));
  const both = `${number}  ${count}`;
  const label = pdf.bold.widthOfTextAtSize(both, size) <= width * 0.92 ? both : number;
  textCentered(pdf, label, center.x, { size, font: pdf.bold, color, top: center.y + size * 0.64 });
}

export function drawRoomTable(pdf: Pdf, view: RoomView, placed: PlacedTable): void {
  const { table, at, taken, isOutside } = placed;
  drawChairs(pdf, view, placed);
  const { shape, width, depth } = tableSize(table);
  const special = TABLE_TYPE_COLORS[table.table_type];
  const fill = special ? hex(special.fill) : COLORS.white;
  const color = special ? hex(special.stroke) : COLORS.forest;
  const stroke = isOutside ? COLORS.coral : color;
  const center = onPage(view, at);
  const label: TableLabel = {
    number: String(tableNumber(table)),
    count: `${taken}/${table.capacity}`,
    over: taken > table.capacity,
    center,
    color,
  };
  if (shape === "round") {
    const diameter = width * view.scale;
    pdf.page.drawCircle({ ...center, size: diameter / 2, color: fill, borderColor: stroke, borderWidth: 1 });
    return labelRound(pdf, label, diameter);
  }
  const box = { center: at, width, depth, rotation: table.plan_rotation ?? 0 };
  drawTurnedBox(pdf, view, box, { fill, stroke, thickness: 1 });
  // The text stays level: across a turned table there is only its depth.
  const across = liesLevel(table) ? width : depth;
  labelLong(pdf, label, { width: across * view.scale, depth: depth * view.scale });
}
