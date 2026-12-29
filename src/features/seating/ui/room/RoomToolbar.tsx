import { useState } from "react";

import { ROOM_FEATURE_KINDS } from "@/shared/domain/enums";
import { t } from "@/shared/i18n";
import { itemAt } from "@/shared/item-at";

import type { RoomChanges } from "../../hooks/useRoomChanges";
import { kindName } from "../../model/room/features";
import type { PlanFeature, Room } from "../../model/room/types";
import { ZOOMS } from "../../model/room/view";
import { RoomSizeForm } from "./RoomSizeForm";

const AddItem = ({ disabled, onAdd }: { disabled: boolean; onAdd: (kind: string) => void }) => (
  <>
    <label className="visually-hidden" htmlFor="room-add">
      {t("Add to the room")}
    </label>
    <select
      id="room-add"
      value=""
      disabled={disabled}
      onChange={({ target }) => {
        if (target.value) onAdd(target.value);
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

interface ZoomProps {
  /** Its place in ZOOMS. */
  zoom: number;
  onZoom: (zoom: number) => void;
}

const ZoomButtons = ({ zoom, onZoom }: ZoomProps) => (
  <span className="room-zoom" role="group" aria-label={t("Zoom")}>
    <button
      type="button"
      className="icon-button"
      aria-label={t("Zoom out")}
      disabled={zoom === 0}
      onClick={() => onZoom(zoom - 1)}
    >
      −
    </button>
    <button
      type="button"
      className="room-zoom-level"
      title={t("Fit the room")}
      aria-label={t("Fit the room")}
      disabled={zoom === 0}
      onClick={() => onZoom(0)}
    >
      {Math.round(itemAt(ZOOMS, zoom) * 100)}%
    </button>
    <button
      type="button"
      className="icon-button"
      aria-label={t("Zoom in")}
      disabled={zoom === ZOOMS.length - 1}
      onClick={() => onZoom(zoom + 1)}
    >
      +
    </button>
  </span>
);

/** Over the plan: add an item, set the room's size, arrange the tables, and zoom. */
export function RoomToolbar({
  canEdit,
  room,
  hasTables,
  changes: { saving, addFeature, arrange, resizeRoom },
  onAdded,
  ...zoom
}: ZoomProps & {
  canEdit: boolean;
  room: Room;
  hasTables: boolean;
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
            <button className="button button-secondary" type="button" disabled={saving || !hasTables} onClick={arrange}>
              {t("Arrange tables")}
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
