import type { Box, Room } from "./types";

/** Zoom steps; 100% shows the whole room in the space the screen has. */
export const ZOOMS = [1, 1.5, 2, 3, 4] as const;
/** The next step in or out from any zoom (a pinch stops between two). */
export function zoomStep(zoom: number, way: "in" | "out"): number {
  const steps = way === "in" ? ZOOMS.filter((step) => step > zoom + 0.01) : ZOOMS.filter((step) => step < zoom - 0.01);
  return (way === "in" ? steps[0] : steps.at(-1)) ?? zoom;
}
/** Kept between the whole room and the closest step. */
export const clampZoom = (zoom: number): number => Math.min(Math.max(...ZOOMS), Math.max(1, zoom));

/** Table numbers never get smaller than this on screen, in pixels. */
const MIN_LABEL_PX = 11;
/** On a phone, what stands over and under the plan: the top bar, the tabs, the toolbar and the tab bar. */
const PHONE_BARS_PX = 240;
/** On a phone a metre takes at least this many pixels when the plan opens: a table for ten is as big as a fingertip. */
const FINGER_PX_PER_METRE = 24;
/** Room kept around the walls for the size labels, in screen pixels. */
const DIMENSION_ROOM_PX = 30;

/** What the screen has for the plan, in pixels. */
export interface PlanSpace {
  width: number;
  screenHeight: number;
  phone: boolean;
  /** The height the box itself gives, when the plan fills the screen. */
  filled?: number;
}

/** How the plan is drawn. Sizes are in metres unless they say pixels. */
export interface PlanView {
  viewBox: string;
  /** The drawing's size on screen, in pixels. */
  pixels: { width: number; height: number };
  pxPerMetre: number;
  /** The smallest text that can still be read. */
  minLabel: number;
  gridStep: number;
  dimension: { size: number; gap: number };
}

/**
 * The width at which a drawing of these proportions fits the box's width and most of the screen's
 * height; on a phone, the height left between the plan's toolbar and the tab bar.
 */
export function fittingWidth(
  { width, screenHeight, phone, filled }: PlanSpace,
  drawing: { width: number; height: number },
): number {
  const height = filled ?? Math.max(180, phone ? screenHeight - PHONE_BARS_PX : screenHeight * 0.62);
  return Math.max(120, Math.min(width || 320, (height * drawing.width) / drawing.height));
}

/** Fits what the plan shows (`bounds`: the room, and anything left outside its walls) on the screen. */
export function planView(bounds: Box, room: Room, zoom: number, space: PlanSpace): PlanView {
  const longest = Math.max(room.width, room.length);
  const sizeWith = (margin: number) => ({
    width: bounds.right - bounds.left + margin * 2,
    height: bounds.bottom - bounds.top + margin * 2,
  });
  // The margin holds the room's size labels: at least DIMENSION_ROOM_PX on screen, whatever the zoom.
  const baseMargin = Math.max(1.2, longest / 25);
  const rough = sizeWith(baseMargin);
  const roughPxPerMetre = (fittingWidth(space, rough) * zoom) / rough.width;
  const margin = Math.max(baseMargin, DIMENSION_ROOM_PX / roughPxPerMetre);

  const drawing = sizeWith(margin);
  const width = fittingWidth(space, drawing) * zoom;
  const pxPerMetre = width / drawing.width;
  const size = 12 / pxPerMetre;
  return {
    viewBox: `${bounds.left - margin} ${bounds.top - margin} ${drawing.width} ${drawing.height}`,
    pixels: { width, height: (width * drawing.height) / drawing.width },
    pxPerMetre,
    minLabel: MIN_LABEL_PX / pxPerMetre,
    gridStep: longest > 60 ? 5 : 1,
    // Size labels sit halfway between the walls and the plan's edge (or 1.2 em off the wall when the
    // plan reaches further, with tables left outside).
    dimension: { size, gap: Math.min(margin / 2, size * 1.2) },
  };
}

/** The zoom a plan opens with: the whole room, or on a phone the part of it where a finger can hit a table. */
export function openingZoom(bounds: Box, room: Room, space: PlanSpace, hasTables: boolean): number {
  if (!space.phone || !hasTables) return 1;
  return clampZoom(FINGER_PX_PER_METRE / planView(bounds, room, 1, space).pxPerMetre);
}
