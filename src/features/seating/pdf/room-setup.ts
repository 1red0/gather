/** For whoever sets the room up: how many tables of each kind, how many chairs, and where everything goes. */
import { t, tn } from "@/shared/i18n";
import { paragraph, section } from "@/shared/pdf/blocks";
import { COLORS } from "@/shared/pdf/colors";
import { columnLeft, columnSpace, endColumns, nextColumn, startColumns, takeRoom } from "@/shared/pdf/columns";
import { line, text, textRight } from "@/shared/pdf/draw";
import type { Pdf } from "@/shared/pdf/pdf";
import { clean, shortened } from "@/shared/pdf/words";

import { featureName } from "../model/room/features";
import { metres } from "../model/room/sizes";
import { turnText } from "../model/room/spoken";
import { tableShape, tableSize } from "../model/room/table-size";
import type { PlanFeature, Point } from "../model/room/types";
import { titleOf } from "../model/seated";
import type { RoomOnPaper } from "./room-on-paper";
import type { PlacedTable } from "./room-tables";

const ROW = 27;
const TITLE = 9;
const DETAILS = 7.5;

/** One thing to put in the room. */
interface Row {
  title: string;
  details: string;
  at: Point;
}

/** "12 round tables × 10": the tables to bring, the most of a kind first. */
function tablesToBring(tables: PlacedTable[]): string[] {
  const kinds = new Map<string, { isRound: boolean; seats: number; count: number }>();
  for (const { table } of tables) {
    const kind = { isRound: tableShape(table) === "round", seats: table.capacity };
    const key = JSON.stringify(kind);
    kinds.set(key, { ...kind, count: (kinds.get(key)?.count ?? 0) + 1 });
  }
  return [...kinds.values()]
    .sort((a, b) => b.count - a.count || b.seats - a.seats)
    .map(({ isRound, seats, count }) =>
      isRound
        ? tn(count, "{n} round table × {seats}", "{n} round tables × {seats}", { seats })
        : tn(count, "{n} long table × {seats}", "{n} long tables × {seats}", { seats }),
    );
}

function tableRow({ table, at }: PlacedTable): Row {
  const { shape, width, depth } = tableSize(table);
  const size = shape === "round" ? `Ø ${metres(width)} m` : `${metres(width)} × ${metres(depth)} m`;
  const chairs = tn(table.capacity, "{n} chair", "{n} chairs");
  const turn = shape === "long" ? turnText(table.plan_rotation) : [];
  return { title: titleOf(table), details: [size, chairs, ...turn].join(" · "), at };
}

function itemRow(feature: PlanFeature): Row {
  const size = `${metres(feature.width)} × ${metres(feature.length)} m`;
  return {
    title: clean(featureName(feature)),
    details: [size, ...turnText(feature.rotation)].join(" · "),
    at: feature,
  };
}

/** Two columns that read down, as long as each other when they fit on the page, each row with the distances to its middle at the right. */
function drawRows(pdf: Pdf, rows: Row[]): void {
  const columns = startColumns(pdf, { count: 2, gap: 20, balanced: false });
  const half = Math.ceil(rows.length / 2);
  const fits = half * ROW <= columnSpace(columns);
  for (const [index, { title, details, at }] of rows.entries()) {
    if (ROW > columnSpace(columns) || (fits && index === half)) nextColumn(pdf, columns);
    const top = takeRoom(columns, ROW);
    const left = columnLeft(columns);
    const right = left + columns.width;
    const place = `→ ${metres(at.x)} m   ↓ ${metres(at.y)} m`;
    const room = columns.width - pdf.bold.widthOfTextAtSize(place, TITLE) - 10;
    text(pdf, shortened(title, pdf.bold, TITLE, room), left, { size: TITLE, font: pdf.bold, top: top - 3 });
    textRight(pdf, place, right, { size: TITLE, font: pdf.bold, color: COLORS.forest, top: top - 3 });
    text(pdf, details, left, { size: DETAILS, color: COLORS.muted, top: top - 14 });
    line(pdf, { left, right, y: top - ROW + 1, thickness: 0.4 });
  }
  endColumns(pdf, columns);
}

export function drawRoomSetup(pdf: Pdf, { room, tables, features }: RoomOnPaper): void {
  section(pdf, t("TO SET UP"), t("What goes where"));
  const chairs = tables.reduce((sum, { table }) => sum + table.capacity, 0);
  const size = t("Room {width} × {length} m", { width: metres(room.width), length: metres(room.length) });
  const bring = [...tablesToBring(tables), tn(chairs, "{n} chair in all", "{n} chairs in all")].join(" · ");
  paragraph(pdf, `${size} · ${bring}`, { size: 10, color: COLORS.ink, font: pdf.bold });
  paragraph(pdf, t("→ from the left wall of the plan and ↓ from its top wall, to the middle of each thing."));
  pdf.y -= 8;
  drawRows(pdf, [...tables.map(tableRow), ...features.map(({ feature }) => itemRow(feature))]);
}
