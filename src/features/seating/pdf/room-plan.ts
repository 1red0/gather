/**
 * The room seen from above, as on the Tables & seating page: walls, a metre
 * grid, the dance floor and other items, and every table with its chairs
 * (taken chairs filled) and its number, matching the table cards.
 */
import { layoutTables } from "../model/room/arrange";
import { roomFor } from "../model/room/room-size";
import { type PlanTable, type Point, type Room, type RoomPlanData } from "../model/room/types";
import { seatsFor } from "../model/seating";
import type { Guest, SeatingTable } from "@/shared/domain/records";
import { locale, t } from "@/shared/i18n";
import { COLORS, paletteColor } from "@/shared/pdf/colors";
import { text, textRight } from "@/shared/pdf/draw";
import { CONTENT_BOTTOM, CONTENT_WIDTH, MARGIN } from "@/shared/pdf/page";
import type { Pdf } from "@/shared/pdf/pdf";

import { drawRoomItem } from "./room-items";
import { drawRoomTable } from "./room-tables";
import { onPage, type RoomView } from "./room-view";

/** Free on every side of the room, for chairs at its walls. */
const PAD = 14;
/** What the size and the note under the room take. */
const NOTES = 20;

/** As large as the width and the rest of the page allow (the heading made sure enough is left). */
function viewOf({ y }: Pdf, room: Room): RoomView {
  const scale = Math.min(
    (CONTENT_WIDTH - PAD * 2) / room.width,
    Math.max(40, y - CONTENT_BOTTOM - NOTES - PAD * 2) / room.length,
  );
  return { left: MARGIN + (CONTENT_WIDTH - room.width * scale) / 2, top: y - PAD, scale };
}

/** The lines of the grid between two walls: a metre apart, or five in a very large room. */
const gridSteps = (length: number, step: number) =>
  Array.from({ length: Math.ceil(length / step) - 1 }, (_, index) => (index + 1) * step);

const metres = (value: number) => new Intl.NumberFormat(locale(), { maximumFractionDigits: 2 }).format(value);

function drawFloor(pdf: Pdf, view: RoomView, room: Room): void {
  const { page } = pdf;
  const { left, top, scale } = view;
  const width = room.width * scale;
  const height = room.length * scale;
  const walls = { x: left, y: top - height, width, height };
  const gridLine = (from: Point, to: Point) =>
    page.drawLine({ start: onPage(view, from), end: onPage(view, to), thickness: 0.3, color: COLORS.line });

  page.drawRectangle({ ...walls, color: paletteColor("room-floor") });
  const step = scale < 8 ? 5 : 1;
  for (const x of gridSteps(room.width, step)) gridLine({ x, y: 0 }, { x, y: room.length });
  for (const y of gridSteps(room.length, step)) gridLine({ x: 0, y }, { x: room.width, y });
  page.drawRectangle({ ...walls, borderColor: COLORS.forest, borderWidth: 1.5 });
  textRight(pdf, `${metres(room.width)} × ${metres(room.length)} m`, left + width, {
    size: 7,
    color: COLORS.muted,
    top: top - height - 4,
  });
}

/** As on the table cards: guests who declined are left out. */
const takenAt = (table: SeatingTable, guests: Guest[]) =>
  seatsFor(guests.filter((guest) => guest.table_id === table.id && guest.rsvp_status !== "no"));

export function drawRoomPlan(pdf: Pdf, tables: SeatingTable[], guests: Guest[], data: RoomPlanData): void {
  const planTables = tables as PlanTable[];
  const room = roomFor(data, planTables);
  const positions = layoutTables(planTables, room, data.features);
  const view = viewOf(pdf, room);

  drawFloor(pdf, view, room);
  for (const feature of data.features) drawRoomItem(pdf, view, feature);
  for (const table of tables) {
    const at = positions.get(table.id);
    if (at) drawRoomTable(pdf, view, { table, at, taken: takenAt(table, guests) });
  }
  pdf.y = view.top - room.length * view.scale - 12;
  text(pdf, t("Filled chairs are taken seats. Table numbers match the table cards on the next pages."), MARGIN, {
    size: 7.5,
    color: COLORS.muted,
  });
  pdf.y -= 16;
}
