/** The dance floor, the bar and whatever else stands in the room, each with its name. */
import { degrees } from "pdf-lib";

import { featureName, isUnlabelled } from "../model/room/features";
import { type PlanFeature, type Point } from "../model/room/types";
import type { PaletteColor } from "@/shared/appearance/palette";
import { COLORS, paletteColor } from "@/shared/pdf/colors";
import { textCentered } from "@/shared/pdf/draw";
import type { Pdf } from "@/shared/pdf/pdf";
import { clean, wrapText } from "@/shared/pdf/words";

import { drawTurnedBox, onPage, type RoomView } from "./room-view";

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
};
/** The smallest size a name is made to fit an item. */
const SMALLEST = 4.5;
/** Of its size, what a line takes. */
const LINE = 1.2;

/** A name, where its middle goes, and the room it has: `across` the page and `deep` down it, in points. */
interface Label {
  name: string;
  center: Point;
  across: number;
  deep: number;
}

function labelOf(view: RoomView, feature: PlanFeature): Label {
  const turned = feature.rotation % 180 === 90;
  return {
    name: clean(featureName(feature)),
    center: onPage(view, feature),
    across: (turned ? feature.length : feature.width) * view.scale - 4,
    deep: (turned ? feature.width : feature.length) * view.scale - 2,
  };
}

/** On one line up the item's length, made smaller and then cut to fit; left out when there is no room for either. */
function drawUpwards({ page, bold }: Pdf, { name, center, across, deep }: Label): void {
  let size = Math.min(8, across * 0.8);
  let shown = name;
  const tooLong = () => bold.widthOfTextAtSize(shown, size) > deep;
  while (size > SMALLEST && tooLong()) size -= 0.5;
  while (shown.length > 2 && tooLong()) shown = `${shown.slice(0, -2).trimEnd()}…`;
  if (size < 4 || tooLong()) return;
  page.drawText(shown, {
    x: center.x + size * 0.36,
    y: center.y - bold.widthOfTextAtSize(shown, size) / 2,
    size,
    font: bold,
    color: COLORS.ink,
    rotate: degrees(90),
  });
}

/** On as many lines as it needs, as large as the item allows. */
function drawAcross(pdf: Pdf, { name, center, across, deep }: Label): void {
  const { bold } = pdf;
  const wrapped = (size: number) => wrapText(name, bold, size, Math.max(10, across));
  const fits = (lines: string[], size: number) =>
    lines.length * size * LINE <= deep && lines.every((words) => bold.widthOfTextAtSize(words, size) <= across);
  let size = 8;
  while (size > SMALLEST && !fits(wrapped(size), size)) size -= 0.5;
  const lines = wrapped(size);
  const top = center.y + (lines.length * size * LINE) / 2;
  lines.forEach((words, index) =>
    textCentered(pdf, words, center.x, { size, font: bold, top: top - index * size * LINE }),
  );
}

export function drawRoomItem(pdf: Pdf, view: RoomView, feature: PlanFeature): void {
  const { kind, width, length, rotation } = feature;
  drawTurnedBox(
    pdf,
    view,
    { center: feature, width, depth: length, rotation },
    {
      fill: paletteColor(FILL[kind] ?? "room-item"),
      stroke: kind === "wall" ? COLORS.forest : paletteColor("room-item-line"),
      thickness: 0.8,
    },
  );
  if (isUnlabelled(kind)) return;
  const label = labelOf(view, feature);
  // A tall, thin item (a bar along a wall) is named up its length, like on the screen.
  const upwards = label.deep > label.across * 1.6 && label.across < 24;
  (upwards ? drawUpwards : drawAcross)(pdf, label);
}
