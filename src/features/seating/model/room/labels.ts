import { isUnlabelled } from "./features";
import { chairOffsets, tableSize } from "./table-size";
import type { PlanFeature, PlanTable, Point, TableShape } from "./types";
import type { PlanView } from "./view";

/** Text widths are estimated: about 0.6 em a character. */
const EM_PER_CHARACTER = 0.6;

/** A room item's name, its size in metres, and whether it reads upwards. */
export interface FeatureLabel {
  text: string;
  size: number;
  sideways: boolean;
}

/** Cut short when it is longer than its item (the full name is in the tooltip and the panel). */
function shortened(name: string, characters: number): string {
  if (name.length <= characters) return name;
  return `${name.slice(0, Math.max(1, characters - 1)).trimEnd()}…`;
}

/** The name written on a room item; none on a wall, nor on an item too thin for any text. */
export function featureLabel(feature: PlanFeature, name: string, minLabel: number): FeatureLabel | null {
  const turned = feature.rotation % 180 === 90;
  const across = turned ? feature.length : feature.width;
  const deep = turned ? feature.width : feature.length;
  const sideways = deep > across * 1.6 && across < 1.6;
  const [along, thickness] = sideways ? [deep, across] : [across, deep];
  // Item names may go a little smaller than table numbers before they are cut short.
  const size = Math.max(
    minLabel * 0.82,
    Math.min(0.55, (along * 0.9) / Math.max(3, name.length * EM_PER_CHARACTER), thickness * 0.5),
  );
  const characters = Math.floor((along * 0.94) / (size * 0.56));
  if (isUnlabelled(feature.kind) || thickness < size * 1.1 || characters < 2) return null;
  return { text: shortened(name, characters), size, sideways };
}

/** How a table is drawn before it is turned: its top, chairs and texts. */
export interface TableDrawing {
  shape: TableShape;
  width: number;
  depth: number;
  chairs: Point[];
  textSize: number;
  /** Whether "5/8" fits next to (long) or under (round) the number; it's in the panel and tooltip too. */
  showsCount: boolean;
}

/** How big things are on the screen. */
type LabelSpace = Pick<PlanView, "pxPerMetre" | "minLabel">;

interface TableTexts {
  number: string;
  count: string;
}

/**
 * Zoomed out, a small table is drawn just big enough to hold its number, and its chairs move out
 * with its edge so they stay visible around it.
 */
function drawRound(table: PlanTable, { number }: TableTexts, view: LabelSpace): TableDrawing {
  const { width } = tableSize(table);
  const showsCount = width * view.pxPerMetre >= 34;
  const fitting = (width * (showsCount ? 0.34 : 0.5)) / Math.max(1, number.length * EM_PER_CHARACTER);
  const textSize = Math.max(view.minLabel, Math.min(0.62, fitting));
  const radius = Math.max(width / 2, textSize * (0.42 + 0.3 * number.length));
  const chairs = chairOffsets(table).map(({ x, y }) => {
    const further = (radius - width / 2) / Math.hypot(x, y) + 1;
    return { x: x * further, y: y * further };
  });
  return { shape: "round", width: radius * 2, depth: radius * 2, chairs, textSize, showsCount };
}

/** Whether a long table lies about level, so a text can go along it. */
export function liesLevel({ plan_rotation }: Pick<PlanTable, "plan_rotation">): boolean {
  const turn = (((plan_rotation ?? 0) % 180) + 180) % 180;
  return turn < 45 || turn > 135;
}

/** Long tables are shallow: number and seats stand side by side on one line. */
function drawLong(table: PlanTable, { number, count }: TableTexts, view: LabelSpace): TableDrawing {
  const size = tableSize(table);
  const textSize = Math.max(view.minLabel, Math.min(0.5, size.depth * 0.6));
  const width = Math.max(size.width, (number.length * EM_PER_CHARACTER + 0.8) * textSize);
  const depth = Math.max(size.depth, textSize * 1.35);
  const chairs = chairOffsets(table).map(({ x, y }) => ({
    x: (x * width) / size.width,
    y: y + Math.sign(y) * ((depth - size.depth) / 2),
  }));
  // Labels stay upright: across a turned long table, only its depth is left for them.
  const across = liesLevel(table) ? width : depth;
  const textWidth = (number.length + 0.7 + count.length * 0.75) * EM_PER_CHARACTER * textSize;
  return { shape: "long", width, depth, chairs, textSize, showsCount: textWidth <= across * 0.92 };
}

/** A table with its labels: as big as the table allows, never too small to read. */
export const tableDrawing = (table: PlanTable, texts: TableTexts, view: LabelSpace): TableDrawing =>
  tableSize(table).shape === "round" ? drawRound(table, texts, view) : drawLong(table, texts, view);
