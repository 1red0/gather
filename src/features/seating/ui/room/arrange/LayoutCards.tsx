import { t } from "@/shared/i18n";

import type { Arranging } from "../../../hooks/useArranging";
import type { Help } from "../../../model/arranging/help";
import type { Layout } from "../../../model/arranging/layouts";
import { metres } from "../../../model/room/sizes";
import type { PlanFeature, Room } from "../../../model/room/types";
import { LayoutPreview } from "./LayoutPreview";

/** About as wide as a card's picture is on a computer, in pixels. */
const CARD_WIDTH = 260;

function patternName({ pattern }: Layout, features: PlanFeature[]): string {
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

/** The ways to lay the tables out, each with its picture, how many tables fit and what would help. */
export function LayoutCards({
  arranging: { layouts, layout, setPattern },
  room,
  features,
}: {
  arranging: Arranging;
  room: Room;
  features: PlanFeature[];
}) {
  return (
    <fieldset className="arrange-cards">
      <legend className="visually-hidden">{t("Layout")}</legend>
      {layouts.map((one) => {
        const { pattern, tables, positions, help, aisle } = one;
        return (
          <label key={pattern} className="arrange-card">
            <input
              className="visually-hidden"
              type="radio"
              name="arrange-pattern"
              checked={one === layout}
              onChange={() => setPattern(pattern)}
            />
            <LayoutPreview layout={one} room={room} features={features} width={CARD_WIDTH} isSmall />
            <span className="arrange-card-title">
              <strong>{patternName(one, features)}</strong>
              <span className={`arrange-fit${positions.size < tables.length ? " is-short" : ""}`}>
                {t("{n}/{total} fit", { n: positions.size, total: tables.length })}
              </span>
            </span>
            <span className="arrange-card-note">{help ? helpText(help) : aisleText(aisle)}</span>
          </label>
        );
      })}
    </fieldset>
  );
}
