import { useState } from "react";

import { ROOM_FEATURE_KINDS } from "@/shared/domain/enums";
import { t } from "@/shared/i18n";
import { NavIcon } from "@/shared/ui/Icons";

import type { Group } from "../../hooks/useGroup";
import type { RoomChanges } from "../../hooks/useRoomChanges";
import { kindName } from "../../model/room/features";
import type { PlanFeature, Room } from "../../model/room/types";
import { RoomSizeForm } from "./RoomSizeForm";
import { FullScreenButton, type FullScreen } from "./FullScreenButton";
import { UndoButtons } from "./UndoButtons";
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

/** Over the plan: add an item, set the room's size, choose a layout for the tables; zoom, and the whole screen. A phone has the first three behind a button. */
export function RoomToolbar({
  canEdit,
  room,
  hasTables,
  onArrange,
  changes,
  group,
  onAdded,
  isFull,
  toggleFull,
  ...zoom
}: ZoomProps &
  FullScreen & {
    canEdit: boolean;
    room: Room;
    hasTables: boolean;
    onArrange: () => void;
    changes: RoomChanges;
    group: Group;
    onAdded: (feature: PlanFeature) => void;
  }) {
  const { saving, addFeature, resizeRoom } = changes;
  const [sizing, setSizing] = useState(false);
  // Without tables the room itself comes first.
  const [isEditing, setIsEditing] = useState(!hasTables);
  return (
    <>
      <div className="room-toolbar no-print">
        {canEdit && (
          <button
            className="button button-secondary room-tools-toggle"
            type="button"
            aria-label={t("Edit the plan")}
            aria-expanded={isEditing}
            onClick={() => setIsEditing(!isEditing)}
          >
            <NavIcon name="edit" /> <span>{t("Edit the plan")}</span>
          </button>
        )}
        {canEdit && (
          <div className={`room-tools${isEditing ? " is-open" : ""}`}>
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
            {hasTables && (
              <button
                className="button button-secondary"
                type="button"
                aria-pressed={group.isPicking}
                onClick={group.togglePicking}
              >
                {t("Pick several")}
              </button>
            )}
          </div>
        )}
        {canEdit && <UndoButtons {...changes} />}
        <ZoomButtons {...zoom} />
        <FullScreenButton isFull={isFull} toggleFull={toggleFull} />
      </div>
      {sizing && canEdit && (
        <RoomSizeForm room={room} saving={saving} onSave={resizeRoom} onClose={() => setSizing(false)} />
      )}
    </>
  );
}
