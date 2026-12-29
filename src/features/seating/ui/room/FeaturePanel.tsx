import { useState } from "react";

import { ROOM_FEATURE_KINDS } from "@/shared/domain/enums";
import { t } from "@/shared/i18n";
import { NavIcon } from "@/shared/ui/Icons";
import { useToast } from "@/shared/ui/Toast";

import { featureName, isUnlabelled, kindName } from "../../model/room/features";
import { keptInside } from "../../model/room/items";
import { featureChanges, itemSizeIn, longestSide, metres, typedSize } from "../../model/room/sizes";
import type { PlanFeature, Room } from "../../model/room/types";
import { RoomPanel, type PanelFrame } from "./RoomPanel";
import { SizeFields } from "./SizeFields";

interface FeatureProps {
  feature: PlanFeature;
  room: Room;
  onSave: (changes: Partial<PlanFeature>) => void;
}

/** What is typed is saved when a field is left, or with Enter. */
function FeatureForm({ feature, room, onSave }: FeatureProps) {
  const showToast = useToast();
  const [label, setLabel] = useState(feature.label ?? "");
  const [typed, setTyped] = useState(() => typedSize(feature));

  function save() {
    const size = itemSizeIn(typed, room);
    if (!size) {
      const max = metres(longestSide(room));
      showToast(t("Sizes go from 0.1 m up to the room's size ({max} m).", { max }), true);
      setTyped(typedSize(feature));
    }
    const changes = featureChanges(feature, label, size);
    if (Object.keys(changes).length) onSave(keptInside(feature, changes, room));
  }

  return (
    <form
      className="room-feature-form"
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
      <label>
        <span>{t("Type")}</span>
        <select value={feature.kind} onChange={({ target }) => onSave({ kind: target.value })}>
          {ROOM_FEATURE_KINDS.map((kind) => (
            <option key={kind} value={kind}>
              {kindName(kind)}
            </option>
          ))}
        </select>
      </label>
      {!isUnlabelled(feature.kind) && (
        <label>
          <span>{t("Label")}</span>
          <input
            value={label}
            maxLength={60}
            placeholder={kindName(feature.kind)}
            onChange={({ target }) => setLabel(target.value)}
            onBlur={save}
          />
        </label>
      )}
      <SizeFields size={typed} onChange={setTyped} onBlur={save} />
      <button type="submit" className="visually-hidden" tabIndex={-1}>
        {t("Save")}
      </button>
    </form>
  );
}

/** The selected room item: its kind, name and size, to turn it or take it out. */
export function FeaturePanel({
  canEdit,
  frame,
  onDelete,
  ...item
}: FeatureProps & { canEdit: boolean; frame: PanelFrame; onDelete: () => void }) {
  const { feature, room, onSave } = item;
  const name = featureName(feature);
  const turned = { rotation: (feature.rotation + 45) % 360 };
  return (
    <RoomPanel frame={frame} title={name} details={`${metres(feature.width)} × ${metres(feature.length)} m`}>
      {canEdit && (
        <>
          <FeatureForm {...item} />
          <div className="room-panel-actions">
            <button
              className="button button-secondary"
              type="button"
              onClick={() => onSave(keptInside(feature, turned, room))}
            >
              ↻ {t("Turn")}
            </button>
            <button
              className="action-button icon-action delete"
              type="button"
              title={t("Delete")}
              aria-label={`${t("Delete")}: ${name}`}
              onClick={onDelete}
            >
              <NavIcon name="trash" />
            </button>
          </div>
        </>
      )}
    </RoomPanel>
  );
}
