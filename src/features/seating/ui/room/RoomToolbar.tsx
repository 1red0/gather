import { useState } from "react";

import { ROOM_FEATURE_KINDS } from "@/shared/domain/enums";
import { t } from "@/shared/i18n";

import type { RoomChanges } from "../../hooks/useRoomChanges";
import { kindName } from "../../model/room/features";
import type { PlanFeature, Room } from "../../model/room/types";
import { zoomStep } from "../../model/room/view";
import { RoomSizeForm } from "./RoomSizeForm";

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

interface ZoomProps {
  /** 1 shows the whole room. */
  zoom: number;
  onZoom: (zoom: number) => void;
}

/** At its last step a button stays focusable, so the keyboard keeps its place. */
function ZoomButtons({ zoom, onZoom }: ZoomProps) {
  const steps = [
    { sign: "−", name: t("Zoom out"), to: zoomStep(zoom, "out"), className: "icon-button" },
    { sign: `${Math.round(zoom * 100)}%`, name: t("Fit the room"), to: 1, className: "room-zoom-level" },
    { sign: "+", name: t("Zoom in"), to: zoomStep(zoom, "in"), className: "icon-button" },
  ];
  return (
    <span className="room-zoom" role="group" aria-label={t("Zoom")}>
      {steps.map(({ sign, name, to, className }) => (
        <button
          key={name}
          type="button"
          className={className}
          title={name}
          aria-label={name}
          aria-disabled={to === zoom}
          onClick={() => {
            if (to !== zoom) onZoom(to);
          }}
        >
          {sign}
        </button>
      ))}
    </span>
  );
}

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
