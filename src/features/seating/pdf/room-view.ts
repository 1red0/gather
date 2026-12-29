/** From metres in the room to points on the page. */
import type { RGB } from "pdf-lib";

import { placePoint } from "../model/room/geometry";
import { type Point } from "../model/room/types";
import type { Pdf } from "@/shared/pdf/pdf";

/** The plan on its page: where the room's top left corner stands, and how many points a metre takes. */
export interface RoomView {
  left: number;
  top: number;
  scale: number;
}

export const onPage = ({ left, top, scale }: RoomView, { x, y }: Point): Point => ({
  x: left + x * scale,
  y: top - y * scale,
});

/** A rectangle in metres, turned about its centre. */
export interface TurnedBox {
  center: Point;
  width: number;
  depth: number;
  rotation: number;
}

/** Its outline as an SVG path. */
function outline({ center, width, depth, rotation }: TurnedBox): string {
  const corners = [
    { x: -width / 2, y: -depth / 2 },
    { x: width / 2, y: -depth / 2 },
    { x: width / 2, y: depth / 2 },
    { x: -width / 2, y: depth / 2 },
  ].map((corner) => placePoint(center, corner, rotation));
  return `M ${corners.map(({ x, y }) => `${x} ${y}`).join(" L ")} Z`;
}

export function drawTurnedBox(
  pdf: Pdf,
  { left, top, scale }: RoomView,
  box: TurnedBox,
  { fill, stroke, thickness }: { fill: RGB; stroke: RGB; thickness: number },
): void {
  pdf.page.drawSvgPath(outline(box), {
    x: left,
    y: top,
    scale,
    color: fill,
    borderColor: stroke,
    borderWidth: thickness / scale,
  });
}
