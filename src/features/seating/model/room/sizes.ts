import { locale } from "@/shared/i18n";

import { isRound } from "./features";
import type { PlanFeature, Room } from "./types";

/** Metres as people read them: "2,5". */
export const metres = (value: number): string =>
  new Intl.NumberFormat(locale(), { maximumFractionDigits: 2 }).format(value);

/** An item's size: "2 × 0,5 m", or how wide it is across when it is round. */
export const sizeText = (item: Pick<PlanFeature, "kind" | "width" | "length">): string =>
  isRound(item) ? `Ø ${metres(item.width)} m` : `${metres(item.width)} × ${metres(item.length)} m`;

/** What is typed for a size, while it is typed. */
export interface TypedSize {
  width: string;
  length: string;
}
export const typedSize = ({ width, length }: Room): TypedSize => ({ width: String(width), length: String(length) });

/** What was typed as a number, with a comma or a point; NaN when it isn't one. */
export const numberIn = (typed: string): number => Number(typed.replace(",", "."));
const isBetween = (value: number, least: number, most: number) => value >= least && value <= most;
const sizeIn = ({ width, length }: TypedSize, least: number, most: number): Room | null => {
  const size = { width: numberIn(width), length: numberIn(length) };
  return isBetween(size.width, least, most) && isBetween(size.length, least, most) ? size : null;
};

/** The room's size, or null when a side isn't between 3 and 200 metres. */
export const roomSizeIn = (typed: TypedSize): Room | null => sizeIn(typed, 3, 200);

/** The largest a side of a room item can be. */
export const longestSide = ({ width, length }: Room): number => Math.max(width, length);

/** An item's size, or null when a side is under 0.1 m or longer than the room. */
export const itemSizeIn = (typed: TypedSize, room: Room): Room | null => sizeIn(typed, 0.1, longestSide(room));

/** Only what differs from the item as it is. */
export function featureChanges(feature: PlanFeature, label: string, size: Room | null): Partial<PlanFeature> {
  return {
    ...(label.trim() !== (feature.label ?? "") && { label: label.trim() || null }),
    ...(size && size.width !== feature.width && { width: size.width }),
    ...(size && size.length !== feature.length && { length: size.length }),
  };
}
