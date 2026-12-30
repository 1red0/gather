import { useState } from "react";

import { ROOM_FEATURE_KINDS } from "@/shared/domain/enums";
import { t } from "@/shared/i18n";
import { NavIcon } from "@/shared/ui/Icons";
import { useToast } from "@/shared/ui/Toast";

import { featureName, isUnlabelled, kindName } from "../../model/room/features";
import { keptInside, turnTo } from "../../model/room/items";
import { featureChanges, itemSizeIn, longestSide, metres, typedSize } from "../../model/room/sizes";
import type { PlanFeature, Room } from "../../model/room/types";
import { RoomPanel, type PanelFrame } from "./RoomPanel";
import { SizeFields } from "./SizeFields";
import { TurnButton } from "./TurnButton";

interface FeatureProps {
  feature: PlanFeature;
  room: Room;
  onSave: (changes: Partial<PlanFeature>) => void;
  /** Turns it to this many degrees. */
  onTurn: (rotation: number) => void;
}

/** The turn in degrees, as a number typed or stepped to; saved when the field is left, or with Enter. */
function AngleField({ rotation, onTurn }: { rotation: number; onTurn: (rotation: number) => void }) {
  const [typed, setTyped] = useState<string | null>(null);
  const save = () => {
    const angle = Math.round(Number(typed));
    if (typed?.trim() && Number.isFinite(angle) && turnTo(angle) !== rotation) onTurn(turnTo(angle));
    setTyped(null);
  };
  return (
    <label className="room-angle">
      <input
        aria-label={t("Angle (°)")}
        inputMode="numeric"
        value={typed ?? String(rotation)}
        maxLength={4}
        onChange={({ target }) => setTyped(target.value)}
        onBlur={save}
        onKeyDown={({ key }) => key === "Enter" && save()}
      />
      <span aria-hidden="true">°</span>
    </label>
  );
}

/** What is typed is saved when a field is left, or with Enter. */
function FeatureForm({ feature, room, onSave }: Omit<FeatureProps, "onTurn">) {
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
  const { feature, onTurn } = item;
  const turnBy = (by: number) => onTurn(turnTo(feature.rotation + by));
  const name = featureName(feature);
  return (
    <RoomPanel frame={frame} title={name} details={`${metres(feature.width)} × ${metres(feature.length)} m`}>
      {canEdit && (
        <>
          <FeatureForm feature={feature} room={item.room} onSave={item.onSave} />
          <div className="room-panel-actions">
            <TurnButton arrow="↺" text={t("Turn left")} onClick={() => turnBy(-45)} />
            <AngleField rotation={feature.rotation} onTurn={onTurn} />
            <TurnButton arrow="↻" text={t("Turn right")} onClick={() => turnBy(45)} />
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
