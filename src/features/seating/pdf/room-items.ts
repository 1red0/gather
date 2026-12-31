/** The dance floor, the bar and whatever else stands in the room, each with its name. */
import { featureName, isRound, isUnlabelled } from "../model/room/features";
import { placePoint } from "../model/room/geometry";
import type { PlanFeature, Point, Room } from "../model/room/types";
import type { PaletteColor } from "@/shared/appearance/palette";
import { COLORS, paletteColor } from "@/shared/pdf/colors";
import { textCentered } from "@/shared/pdf/draw";
import type { Pdf } from "@/shared/pdf/pdf";
import { clean, shortened, wrapText } from "@/shared/pdf/words";

import { drawUpwards } from "./room-text";
import { drawDisc, drawTurnedBox, onPage, type RoomView } from "./room-view";

const FILL: Record<string, PaletteColor> = {
  dance_floor: "room-dance",
  stage: "room-stage",
  dj: "room-stage",
  bar: "room-bar",
  buffet: "room-bar",
  cake: "room-cake",
  candy_bar: "room-candy",
  salt_bar: "room-salt",
  gentlemens_corner: "room-gents",
  photo_corner: "room-photo",
  entrance: "surface",
  wall: "forest",
  round_pillar: "forest",
  square_pillar: "forest",
};
/** The smallest size a name is made to fit an item. */
const SMALLEST = 5;
/** Of its size, what a line takes. */
const LINE = 1.2;
/** The size of a name beside its item. */
const BESIDE = 7.5;

/** An item, and whether it stands out of the room. */
export interface PlacedItem {
  feature: PlanFeature;
  isOutside: boolean;
  room: Room;
}

/** A name, where its middle goes, and the room it has: `across` the page and `deep` down it, in points. */
interface Label {
  name: string;
  center: Point;
  across: number;
  deep: number;
}

const isOnItsSide = ({ rotation }: PlanFeature) => rotation % 180 === 90;

function labelOf(view: RoomView, feature: PlanFeature): Label {
  const turned = isOnItsSide(feature);
  return {
    name: clean(featureName(feature)),
    center: onPage(view, feature),
    across: (turned ? feature.length : feature.width) * view.scale - 4,
    deep: (turned ? feature.width : feature.length) * view.scale - 2,
  };
}

/** On one line up the item's length, made smaller and then cut to fit. */
function writeUpwards(pdf: Pdf, { name, center, across, deep }: Label): void {
  let size = Math.min(8, across * 0.8);
  while (size > SMALLEST && pdf.bold.widthOfTextAtSize(name, size) > deep) size -= 0.5;
  drawUpwards(pdf, shortened(name, pdf.bold, size, deep), center, { size, font: pdf.bold });
}

/** On as many lines as it needs, as large as the item allows; cut on one line when not even the smallest fit. */
function writeAcross(pdf: Pdf, { name, center, across, deep }: Label): void {
  const { bold } = pdf;
  const isWhole = (lines: string[]) => lines.join(" ") === name;
  const fits = (lines: string[], size: number) => lines.length * size * LINE <= deep && isWhole(lines);
  let size = 8;
  while (size > SMALLEST && !fits(wrapText(name, bold, size, across), size)) size -= 0.5;
  const wrapped = wrapText(name, bold, size, across);
  const lines = fits(wrapped, size) ? wrapped : [shortened(name, bold, size, across)];
  const top = center.y + (lines.length * size * LINE) / 2;
  lines.forEach((words, index) =>
    textCentered(pdf, words, center.x, { size, font: bold, top: top - index * size * LINE }),
  );
}

/** The way through the item's long side that goes to the middle of the room: 1 or -1 along its own length. */
function inward({ x, y, rotation }: PlanFeature, room: Room): 1 | -1 {
  const way = placePoint({ x: 0, y: 0 }, { x: 0, y: 1 }, rotation);
  return way.x * (room.width / 2 - x) + way.y * (room.length / 2 - y) >= 0 ? 1 : -1;
}

/** The name of a thin item stands beside it: outside the wall for a door, on the floor for the rest. */
function writeBeside(pdf: Pdf, view: RoomView, { feature, room }: PlacedItem): void {
  const { kind, length } = feature;
  const side = inward(feature, room) * (kind === "entrance" ? -1 : 1);
  const far = (length / 2 + 8 / view.scale) * side;
  const center = onPage(view, placePoint(feature, { x: 0, y: far }, feature.rotation));
  const name = clean(featureName(feature));
  const style = { size: BESIDE, font: pdf.bold };
  if (isOnItsSide(feature)) drawUpwards(pdf, name, center, style);
  else textCentered(pdf, name, center.x, { ...style, top: center.y + BESIDE * 0.64 });
}

/** A door as on an architect's plan: its two leaves open into the room, each with the quarter circle it sweeps. */
function drawDoor(pdf: Pdf, view: RoomView, { feature, room }: PlacedItem): void {
  const leaf = feature.width / 2;
  const way = inward(feature, room);
  const from = (x: number, y: number) => {
    const point = placePoint(feature, { x, y: y * way }, feature.rotation);
    return `${point.x} ${point.y}`;
  };
  const leafAt = (side: 1 | -1) => {
    const sweep = side * way === 1 ? 1 : 0;
    return `M ${from(side * leaf, 0)} L ${from(side * leaf, leaf)} A ${leaf} ${leaf} 0 0 ${sweep} ${from(0, 0)}`;
  };
  pdf.page.drawSvgPath(`${leafAt(-1)} ${leafAt(1)}`, {
    x: view.left,
    y: view.top,
    scale: view.scale,
    borderColor: COLORS.forest,
    borderWidth: 0.8 / view.scale,
  });
}

function writeName(pdf: Pdf, view: RoomView, item: PlacedItem): void {
  const label = labelOf(view, item.feature);
  // A tall, thin item (a bar along a wall) is named up its length, like on the screen.
  const upwards = label.deep > label.across * 1.6 && label.across < 24;
  const [along, thickness] = upwards ? [label.deep, label.across] : [label.across, label.deep];
  if (item.feature.kind === "entrance" || thickness < SMALLEST * LINE || along < SMALLEST * 3)
    return writeBeside(pdf, view, item);
  (upwards ? writeUpwards : writeAcross)(pdf, label);
}

export function drawRoomItem(pdf: Pdf, view: RoomView, item: PlacedItem): void {
  const { kind, width, length, rotation } = item.feature;
  const line = isUnlabelled(kind) ? COLORS.forest : paletteColor("room-item-line");
  const look = {
    fill: paletteColor(FILL[kind] ?? "room-item"),
    stroke: item.isOutside ? COLORS.coral : line,
    thickness: item.isOutside ? 1.6 : 0.8,
  };
  if (isRound(item.feature)) drawDisc(pdf, view, { center: item.feature, width }, look);
  else drawTurnedBox(pdf, view, { center: item.feature, width, depth: length, rotation }, look);
  if (kind === "entrance") drawDoor(pdf, view, item);
  if (!isUnlabelled(kind)) writeName(pdf, view, item);
}
