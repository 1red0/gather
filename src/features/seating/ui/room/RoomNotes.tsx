import { t, tn } from "@/shared/i18n";

import type { RoomLayout } from "../../hooks/useRoomLayout";
import { metres } from "../../model/room/sizes";

/** What overlaps or sticks out, in words; "" when nothing does. */
function clashText({ clashes, outside }: RoomLayout): string {
  return [
    clashes.size > 0 && tn(clashes.size, "{n} table overlaps or sticks out", "{n} tables overlap or stick out"),
    outside.size > 0 && tn(outside.size, "{n} room item sticks out", "{n} room items stick out"),
  ]
    .filter(Boolean)
    .join(", ");
}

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
  const clash = clashText(layout);
  return (
    <p className="room-status" aria-live="polite">
      {t("Room {width} × {length} m", { width: metres(room.width), length: metres(room.length) })}
      {canEdit && (
        <>
          {!sizeIsSaved && ` · ${t("size not set yet")}`}
          {unplaced > 0 && ` · ${tn(unplaced, "{n} table not placed yet", "{n} tables not placed yet")}`}
          {clash && <strong className="room-warning"> · {clash}</strong>}
        </>
      )}
    </p>
  );
}

/** How to use the plan, while nothing is selected. */
export const RoomHint = ({ canEdit }: { canEdit: boolean }) => (
  <p className="room-hint no-print">
    {canEdit ? (
      <>
        <span className="hint-pointer">
          {t(
            "Drag tables and room items to move them, or select one and use the arrow keys. Drop guests from the list onto a table to seat them.",
          )}
        </span>
        <span className="hint-touch">
          {t(
            "Drag a table with your finger to move it. Tap a table to see who sits there; to seat someone, tap them under Not seated first, then tap a table here.",
          )}
        </span>
      </>
    ) : (
      t("Select a table to see who sits there.")
    )}
  </p>
);
