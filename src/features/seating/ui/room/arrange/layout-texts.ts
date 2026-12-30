import { t } from "@/shared/i18n";

import type { Help } from "../../../model/arranging/help";
import type { Layout } from "../../../model/arranging/layouts";
import { metres } from "../../../model/room/sizes";
import type { PlanFeature } from "../../../model/room/types";

/** What a way to lay the tables out is called. */
export function patternName({ pattern }: Layout, features: PlanFeature[]): string {
  if (pattern === "rows") return t("Straight rows");
  if (pattern === "staggered") return t("Staggered");
  const hasFloor = features.some(({ kind }) => kind === "dance_floor");
  return hasFloor ? t("Around the dance floor") : t("Around the middle");
}

function helpText(help: Help): string {
  if (help.kind === "fewer") return t("What helps: fewer or smaller tables");
  const size = { width: metres(help.size.width), length: metres(help.size.length) };
  return help.kind === "room"
    ? t("What helps: a room of {width} × {length} m", size)
    : t("What helps: a dance floor of {width} × {length} m", size);
}

const aisleText = (aisle: number | null): string =>
  aisle === null
    ? t("At least {n} m between tables", { n: metres(0.9) })
    : t("Narrowest way: {n} m", { n: metres(Math.floor(aisle * 10 + 0.01) / 10) });

/** What would give every table a place or, when all have one, how wide the narrowest way is. */
export const layoutNote = ({ help, aisle }: Layout): string => (help ? helpText(help) : aisleText(aisle));

/** How many tables have a place. */
export const fitText = ({ positions, tables }: Layout): string =>
  t("{n}/{total} fit", { n: positions.size, total: tables.length });
export const isShort = ({ positions, tables }: Layout): boolean => positions.size < tables.length;
