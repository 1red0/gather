import { t } from "@/shared/i18n";

import type { Arranging } from "../../../hooks/useArranging";
import type { PlanFeature, Room } from "../../../model/room/types";
import { fitText, isShort, layoutNote, patternName } from "./layout-texts";
import { LayoutPreview } from "./LayoutPreview";

/** About as wide as a card's picture is on a computer, in pixels. */
const CARD_WIDTH = 260;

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
        const { pattern } = one;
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
              <span className={`arrange-fit${isShort(one) ? " is-short" : ""}`}>{fitText(one)}</span>
            </span>
            <span className="arrange-card-note">{layoutNote(one)}</span>
          </label>
        );
      })}
    </fieldset>
  );
}
