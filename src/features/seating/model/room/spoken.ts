import type { SeatingTable } from "@/shared/domain/records";
import { t } from "@/shared/i18n";

import { tableNumber } from "../seating";
import { featureName } from "./features";
import { isSame, type Item } from "./items";
import type { Problems } from "./overlaps";
import { metres } from "./sizes";
import type { PlanFeature, Point } from "./types";

/** What is in the room, by name. */
export interface Named {
  tables: SeatingTable[];
  features: PlanFeature[];
}

/** A table by its number, a room item by its name. */
export function itemName({ type, id }: Item, { tables, features }: Named): string {
  if (type === "table") {
    const table = tables.find((one) => one.id === id);
    return table ? t("Table {id}", { id: tableNumber(table) }) : "";
  }
  const feature = features.find((one) => one.id === id);
  return feature ? featureName(feature) : "";
}

/** Where something stands, for who can't see the plan. */
export const placeText = ({ x, y }: Point): string =>
  t("{x} m from the left, {y} m from the top", { x: metres(x), y: metres(y) });

/** What is wrong with one thing on the plan, in words; empty when nothing is. */
export function problemTexts(item: Item, { overlapping, outside, blocking }: Problems, named: Named): string[] {
  const others = overlapping.find((one) => isSame(one.item, item))?.others ?? [];
  const isIn = (list: Item[]) => list.some((one) => isSame(one, item));
  return [
    ...(others.length ? [t("overlaps {items}", { items: others.map((one) => itemName(one, named)).join(", ") })] : []),
    ...(isIn(outside) ? [t("sticks out of the room")] : []),
    ...(isIn(blocking) ? [t("blocks the entrance")] : []),
  ];
}

/** "turned 45°", or nothing when it stands straight. */
export const turnText = (rotation: number | null | undefined): string[] =>
  rotation ? [t("turned {n}°", { n: rotation })] : [];
