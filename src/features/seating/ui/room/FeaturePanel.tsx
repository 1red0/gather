import { useState } from "react";

import { ROOM_FEATURE_KINDS } from "@/shared/domain/enums";
import { t } from "@/shared/i18n";
import { NavIcon } from "@/shared/ui/Icons";
import { useToast } from "@/shared/ui/Toast";

import { featureName, isRound, isUnlabelled, kindName, ofKind } from "../../model/room/features";
import { keptInside, turnTo } from "../../model/room/items";
import { featureChanges, itemSizeIn, longestSide, metres, sizeText, typedSize } from "../../model/room/sizes";
import type { PlanFeature, Point, Room } from "../../model/room/types";
import { CopyButton } from "./CopyButton";
import { PlaceFields } from "./PlaceFields";
import { RoomPanel, type PanelFrame } from "./RoomPanel";
import { SizeFields } from "./SizeFields";
import { TurnButton } from "./TurnButton";
import { TypedNumber } from "./TypedNumber";

interface FeatureProps {
  feature: PlanFeature;
  room: Room;
  onSave: (changes: Partial<PlanFeature>) => void;
  /** Turns it to this many degrees. */
  onTurn: (rotation: number) => void;
}

/** The turn in degrees, as a number typed or stepped to. */
const AngleField = ({ rotation, onTurn }: { rotation: number; onTurn: (rotation: number) => void }) => (
  <span className="room-angle">
    <TypedNumber
      label={t("Angle (°)")}
      shown={String(rotation)}
      onSave={(angle) => {
        const turned = turnTo(Math.round(angle));
        if (turned !== rotation) onTurn(turned);
      }}
    />
    <span aria-hidden="true">°</span>
  </span>
);

/** What is typed is saved when a field is left, or with Enter. */
function FeatureForm({ feature, room, onSave }: Omit<FeatureProps, "onTurn">) {
  const showToast = useToast();
  const [label, setLabel] = useState(feature.label ?? "");
  const [typed, setTyped] = useState(() => typedSize(feature));

  function save(sizes = typed) {
    const size = itemSizeIn(sizes, room);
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
        <select
          value={feature.kind}
          onChange={({ target }) => {
            const changes = ofKind(target.value, feature);
            setTyped(typedSize({ ...feature, ...changes }));
            onSave(changes);
          }}
        >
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
            onBlur={() => save()}
          />
        </label>
      )}
      {isRound(feature) ? (
        <label>
          <span aria-hidden="true">{t("Diameter (m)")}</span>
          <TypedNumber
            label={t("Diameter (m)")}
            shown={metres(feature.width)}
            onSave={(across) => save(typedSize({ width: across, length: across }))}
          />
        </label>
      ) : (
        <SizeFields size={typed} onChange={setTyped} onBlur={() => save()} />
      )}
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
  onMove,
  onCopy,
  onDelete,
  ...item
}: FeatureProps & {
  canEdit: boolean;
  frame: PanelFrame;
  onMove: (at: Point) => void;
  onCopy: () => void;
  onDelete: () => void;
}) {
  const { feature, onTurn } = item;
  const turnBy = (by: number) => onTurn(turnTo(feature.rotation + by));
  const name = featureName(feature);
  return (
    <RoomPanel frame={frame} title={name} details={sizeText(feature)}>
      {canEdit && (
        <>
          <FeatureForm feature={feature} room={item.room} onSave={item.onSave} />
          <PlaceFields at={feature} onMove={onMove} />
          <div className="room-panel-actions">
            {!isRound(feature) && (
              <>
                <TurnButton arrow="↺" text={t("Turn left")} onClick={() => turnBy(-45)} />
                <AngleField rotation={feature.rotation} onTurn={onTurn} />
                <TurnButton arrow="↻" text={t("Turn right")} onClick={() => turnBy(45)} />
              </>
            )}
            <CopyButton onCopy={onCopy} />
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
