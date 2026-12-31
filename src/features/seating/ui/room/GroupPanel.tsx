import { t, tn } from "@/shared/i18n";

import type { Group } from "../../hooks/useGroup";
import type { RoomChanges } from "../../hooks/useRoomChanges";
import { evenlySpaced, inLine } from "../../model/room/group";
import type { Room } from "../../model/room/types";
import { RoomPanel, type PanelFrame } from "./RoomPanel";

/** What can be done to the tables that are picked together. */
export function GroupPanel({
  group: { members },
  room,
  changes,
  frame,
}: {
  group: Group;
  room: Room;
  changes: RoomChanges;
  frame: PanelFrame;
}) {
  const count = members.length;
  const ways = [
    { name: t("In a row"), least: 2, places: () => inLine(members, "row", room) },
    { name: t("In a column"), least: 2, places: () => inLine(members, "column", room) },
    { name: t("Equal spaces"), least: 3, places: () => evenlySpaced(members, room) },
  ];
  return (
    <RoomPanel
      frame={frame}
      title={tn(count, "{n} table picked", "{n} tables picked")}
      details={count < 2 ? t("Pick at least one more.") : t("Drag one of them and the others come along.")}
    >
      <div className="room-panel-actions">
        {ways.map(({ name, least, places }) => (
          <button
            key={name}
            className="button button-secondary"
            type="button"
            aria-disabled={count < least}
            onClick={() => {
              if (count >= least)
                changes.placeTables(places(), tn(count, "{n} table put in line.", "{n} tables put in line."));
            }}
          >
            {name}
          </button>
        ))}
      </div>
    </RoomPanel>
  );
}
