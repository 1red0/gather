import { t } from "@/shared/i18n";

import { metres } from "../../model/room/sizes";
import type { Point } from "../../model/room/types";
import { TypedNumber } from "./TypedNumber";

/** Where the middle of a table or room item is, to the centimetre, to type what the venue's sketch says. */
export const PlaceFields = ({ at, onMove }: { at: Point; onMove: (at: Point) => void }) => (
  <fieldset className="room-feature-form room-place">
    <legend>{t("Where its middle is")}</legend>
    <label>
      <span aria-hidden="true">{t("From the left (m)")}</span>
      <TypedNumber label={t("From the left (m)")} shown={metres(at.x)} onSave={(x) => onMove({ x, y: at.y })} />
    </label>
    <label>
      <span aria-hidden="true">{t("From the top (m)")}</span>
      <TypedNumber label={t("From the top (m)")} shown={metres(at.y)} onSave={(y) => onMove({ x: at.x, y })} />
    </label>
  </fieldset>
);
