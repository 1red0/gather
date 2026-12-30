/**
 * The room seen from above, as on the Tables & seating page: walls, a metre
 * grid, the dance floor and other items, and every table with its chairs
 * (taken chairs filled) and its number, matching the table cards. A wide room
 * lies on a page on its side.
 */
import { metres } from "../model/room/sizes";
import type { Point, Room } from "../model/room/types";
import { t } from "@/shared/i18n";
import { PAGE_HEADING_SPACE, section } from "@/shared/pdf/blocks";
import { COLORS, paletteColor } from "@/shared/pdf/colors";
import { textCentered } from "@/shared/pdf/draw";
import { CONTENT_BOTTOM, MARGIN, PAGE_HEIGHT, PAGE_WIDTH } from "@/shared/pdf/page";
import type { Pdf } from "@/shared/pdf/pdf";

import { drawRoomItem } from "./room-items";
import { drawLegend, LEGEND_HEIGHT } from "./room-legend";
import type { RoomOnPaper } from "./room-on-paper";
import { drawRoomTable } from "./room-tables";
import { drawUpwards } from "./room-text";
import { onPage, type RoomView } from "./room-view";

/** Free on every side, for the sizes and the names of doors outside the walls. */
const PAD = 28;
/** How far the sizes stand from what is drawn. */
const SIZE_GAP = 22;

/** The points a metre takes on a page of this size, under its heading and above the legend. */
function scaleOn(page: { width: number; height: number }, drawing: Room): number {
  const width = page.width - (MARGIN + PAD) * 2;
  const height = page.height - MARGIN - PAGE_HEADING_SPACE - CONTENT_BOTTOM - LEGEND_HEIGHT - PAD * 2;
  return Math.min(width / drawing.width, height / drawing.length);
}

/** Which way the page lies, and how large the plan is on it: as large as it can be. */
function paperFor({ bounds }: RoomOnPaper) {
  const drawing = { width: bounds.right - bounds.left, length: bounds.bottom - bounds.top };
  const upright = scaleOn({ width: PAGE_WIDTH, height: PAGE_HEIGHT }, drawing);
  const wide = scaleOn({ width: PAGE_HEIGHT, height: PAGE_WIDTH }, drawing);
  return { drawing, isWide: wide > upright, scale: Math.max(upright, wide) };
}

/** The lines of the grid between two walls. */
const gridSteps = (length: number, step: number) =>
  Array.from({ length: Math.ceil(length / step) - 1 }, (_, index) => (index + 1) * step);

/** A square of the grid is a metre wide, or five in a very large room. */
const gridStep = ({ scale }: RoomView) => (scale < 8 ? 5 : 1);

function drawFloor(pdf: Pdf, view: RoomView, room: Room): void {
  const { page } = pdf;
  const corner = onPage(view, { x: 0, y: room.length });
  const walls = { ...corner, width: room.width * view.scale, height: room.length * view.scale };
  const gridLine = (from: Point, to: Point) =>
    page.drawLine({ start: onPage(view, from), end: onPage(view, to), thickness: 0.3, color: COLORS.line });

  page.drawRectangle({ ...walls, color: paletteColor("room-floor") });
  const step = gridStep(view);
  for (const x of gridSteps(room.width, step)) gridLine({ x, y: 0 }, { x, y: room.length });
  for (const y of gridSteps(room.length, step)) gridLine({ x: 0, y }, { x: room.width, y });
  page.drawRectangle({ ...walls, borderColor: COLORS.forest, borderWidth: 1.5 });
}

/** How long the room is, along its top and left walls. */
function drawSizes(pdf: Pdf, view: RoomView, { room, bounds }: RoomOnPaper): void {
  const top = onPage(view, { x: room.width / 2, y: bounds.top });
  const left = onPage(view, { x: bounds.left, y: room.length / 2 });
  const style = { size: 9, font: pdf.bold, color: COLORS.muted };
  textCentered(pdf, `${metres(room.width)} m`, top.x, { ...style, top: top.y + SIZE_GAP });
  drawUpwards(pdf, `${metres(room.length)} m`, { x: left.x - SIZE_GAP, y: left.y }, style);
}

export function drawRoomPlan(pdf: Pdf, plan: RoomOnPaper): void {
  const { bounds, room } = plan;
  const { drawing, isWide, scale } = paperFor(plan);
  section(pdf, t("FROM ABOVE"), t("Room plan"), isWide);
  const view: RoomView = {
    // The room's corner; what stands out of the room is drawn before it.
    left: (pdf.page.getWidth() - drawing.width * scale) / 2 - bounds.left * scale,
    top: pdf.y - PAD + bounds.top * scale,
    scale,
  };
  drawFloor(pdf, view, room);
  for (const item of plan.features) drawRoomItem(pdf, view, { ...item, room });
  for (const table of plan.tables) drawRoomTable(pdf, view, table);
  drawSizes(pdf, view, plan);
  pdf.y -= PAD * 2 + drawing.length * scale;
  drawLegend(pdf, plan, gridStep(view));
}
