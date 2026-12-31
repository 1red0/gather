import { t, tn } from "@/shared/i18n";

import type { RoomLayout } from "../../hooks/useRoomLayout";
import { metres } from "../../model/room/sizes";

/** The room's size and, for whoever can edit, what is left to do. */
export function RoomStatus({
  layout,
  sizeIsSaved,
  canEdit,
}: {
  layout: RoomLayout;
  sizeIsSaved: boolean;
  canEdit: boolean;
}) {
  const { room, spots } = layout;
  const unplaced = [...spots.values()].filter(({ placed }) => !placed).length;
  return (
    <p className="room-status" aria-live="polite">
      {t("Room {width} × {length} m", { width: metres(room.width), length: metres(room.length) })}
      {canEdit && !sizeIsSaved && ` · ${t("size not set yet")}`}
      {canEdit && unplaced > 0 && ` · ${tn(unplaced, "{n} table not placed yet", "{n} tables not placed yet")}`}
    </p>
  );
}

/** How to use the plan, while nothing is selected. Its place stays, so the page doesn't jump under the mouse. */
export const RoomHint = ({ canEdit, isQuiet }: { canEdit: boolean; isQuiet: boolean }) => (
  <p className={`room-hint no-print${isQuiet ? " is-quiet" : ""}`}>
    {canEdit ? (
      <>
        <span className="hint-pointer">
          {t("Drag tables and room items to move them. Drop guests from the list onto a table to seat them.")}{" "}
          {t("Draw a box with Shift to pick several tables, and move them together.")}
        </span>
        <span className="hint-touch">
          {t(
            "Hold your finger on a table until it lifts, then drag it. Zoom with two fingers. Tap a table to see who sits there or to seat someone.",
          )}
        </span>
      </>
    ) : (
      t("Select a table to see who sits there.")
    )}
  </p>
);

/** The id of the text that says which keys the plan answers to. */
export const KEYS_HINT = "room-keys";

/** For the keyboard, and for who hears the plan instead of seeing it: the keys, and where something is while it moves. */
export const RoomVoice = ({ canEdit, saying }: { canEdit: boolean; saying: string }) => (
  <>
    <p id={KEYS_HINT} className="visually-hidden">
      {canEdit
        ? t(
            "The arrow keys go from one table to the next, and a table's number goes to it. Enter opens it. Space picks it up: the arrows move it, a metre at a time with Shift, Space puts it down and Escape puts it back. Shift and Enter pick several tables, which move together. Delete removes a room item.",
          )
        : t("The arrow keys go from one table to the next, and a table's number goes to it. Enter opens it.")}
    </p>
    <p className="visually-hidden" aria-live="assertive">
      {saying}
    </p>
  </>
);
