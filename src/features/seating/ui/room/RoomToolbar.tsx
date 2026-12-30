import { useState } from "react";

import { ROOM_FEATURE_KINDS } from "@/shared/domain/enums";
import { t } from "@/shared/i18n";

import type { RoomChanges } from "../../hooks/useRoomChanges";
import { kindName } from "../../model/room/features";
import type { PlanFeature, Room } from "../../model/room/types";
import { RoomSizeForm } from "./RoomSizeForm";
import { ZoomButtons, type ZoomProps } from "./ZoomButtons";

const AddItem = ({ disabled, onAdd }: { disabled: boolean; onAdd: (kind: string) => void }) => (
  <>
    <label className="visually-hidden" htmlFor="room-add">
      {t("Add to the room")}
    </label>
    <select
      id="room-add"
      value=""
      // Not disabled: the keyboard would lose its place while the item is saved.
      aria-disabled={disabled}
      onChange={({ target }) => {
        if (target.value && !disabled) onAdd(target.value);
      }}
    >
      <option value="">{t("+ Add to the room…")}</option>
      {ROOM_FEATURE_KINDS.map((kind) => (
        <option key={kind} value={kind}>
          {kindName(kind)}
        </option>
      ))}
    </select>
  </>
);

/** Over the plan: add an item, set the room's size, choose a layout for the tables, and zoom. */
export function RoomToolbar({
  canEdit,
  room,
  hasTables,
  onArrange,
  changes: { saving, addFeature, resizeRoom },
  onAdded,
  ...zoom
}: ZoomProps & {
  canEdit: boolean;
  room: Room;
  hasTables: boolean;
  onArrange: () => void;
  changes: RoomChanges;
  onAdded: (feature: PlanFeature) => void;
}) {
  const [sizing, setSizing] = useState(false);
  return (
    <>
      <div className="room-toolbar no-print">
        {canEdit && (
          <>
            <AddItem disabled={saving} onAdd={(kind) => addFeature(kind, onAdded)} />
            <button
              className="button button-secondary"
              type="button"
              aria-expanded={sizing}
              onClick={() => setSizing(!sizing)}
            >
              {t("Room size")}
            </button>
            <button
              className="button button-secondary"
              type="button"
              disabled={saving || !hasTables}
              onClick={onArrange}
            >
              {t("Preset layouts")}
            </button>
          </>
        )}
        <ZoomButtons {...zoom} />
      </div>
      {sizing && canEdit && (
        <RoomSizeForm room={room} saving={saving} onSave={resizeRoom} onClose={() => setSizing(false)} />
      )}
    </>
  );
}
