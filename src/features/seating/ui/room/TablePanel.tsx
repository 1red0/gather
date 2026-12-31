import { SINGLE_TABLE_TYPES } from "@/shared/domain/enums";
import { choiceLabel } from "@/features/records/model/choices";
import type { SeatingTable } from "@/shared/domain/records";
import { t } from "@/shared/i18n";
import { NavIcon } from "@/shared/ui/Icons";
import { RadioGroup } from "@/shared/ui/RadioGroup";

import { useGuestDrop } from "../../hooks/useGuestDrop";
import type { LoadedSeating } from "../../hooks/useSeating";
import type { RoomChanges } from "../../hooks/useRoomChanges";
import type { Spot } from "../../model/room/arrange";
import { isLocked } from "../../model/room/items";
import { tableShape } from "../../model/room/table-size";
import { seatsTaken, tableTitle } from "../../model/seating";
import { CopyButton } from "./CopyButton";
import { PlaceFields } from "./PlaceFields";
import { RoomPanel, type PanelFrame } from "./RoomPanel";
import { TurnButton } from "./TurnButton";
import { SeatHere, SeatSomeone, WhoSits } from "./WhoSits";

interface EditProps {
  table: SeatingTable;
  changes: RoomChanges;
  onEdit: (table: SeatingTable) => void;
  onCopy: () => void;
}

function ShapeActions({ table, changes }: Pick<EditProps, "table" | "changes">) {
  const shape = tableShape(table);
  return (
    <>
      <RadioGroup
        className="segmented"
        aria-label={t("Shape")}
        chosen={shape}
        onPick={(value) => {
          if (shape !== value) changes.reshapeTable(table, value);
        }}
        options={[
          { value: "round", content: t("Round") },
          { value: "long", content: t("Long") },
        ]}
      />
      {shape === "long" && (
        <>
          <TurnButton arrow="↺" text={t("Turn left")} onClick={() => changes.turnTable(table, -45)} />
          <TurnButton arrow="↻" text={t("Turn right")} onClick={() => changes.turnTable(table, 45)} />
        </>
      )}
    </>
  );
}

/** A locked table can't be turned or reshaped either. */
function TableActions({ table, canLock, changes, onEdit, onCopy }: EditProps & { canLock: boolean }) {
  const locked = isLocked(table);
  return (
    <div className="room-panel-actions">
      {!locked && <ShapeActions table={table} changes={changes} />}
      {(locked || canLock) && (
        <button
          className="button button-secondary room-lock-button"
          type="button"
          title={t("A locked table stays where it is when you arrange the others.")}
          onClick={() => changes.lockTable(table)}
        >
          <NavIcon name="lock" />
          {locked ? t("Unlock") : t("Lock")}
        </button>
      )}
      {!SINGLE_TABLE_TYPES.includes(table.table_type) && <CopyButton onCopy={onCopy} />}
      <button
        className="action-button icon-action"
        type="button"
        title={t("Edit table")}
        aria-label={`${t("Edit")}: ${tableTitle(table)}`}
        onClick={() => onEdit(table)}
      >
        <NavIcon name="edit" />
      </button>
    </div>
  );
}

/** Who sits at the selected table, and what can be done to it. */
export function TablePanel({
  seating,
  canEdit,
  spot,
  frame,
  ...edit
}: EditProps & { seating: LoadedSeating; canEdit: boolean; spot: Spot | undefined; frame: PanelFrame }) {
  const { table } = edit;
  const { capacity } = table;
  const drop = useGuestDrop(canEdit, seating.move);
  const taken = seatsTaken(seating.guests, table.id);
  const seats = t("{taken} of {capacity} seats taken", { taken, capacity });
  return (
    <RoomPanel
      frame={frame}
      dropProps={drop.dropProps("panel", table.id)}
      title={tableTitle(table)}
      details={`${choiceLabel("table_type", table.table_type)} · ${seats}`}
    >
      {canEdit && <SeatHere table={table} seating={seating} />}
      <WhoSits table={table} seating={seating} canEdit={canEdit} onLeave={frame.onClose} />
      {canEdit && <SeatSomeone key={table.id} table={table} seating={seating} />}
      {canEdit && spot && !spot.isWaiting && !isLocked(table) && (
        <PlaceFields at={spot} onMove={(at) => edit.changes.moveTo({ type: "table", id: table.id }, at)} />
      )}
      {canEdit && <TableActions {...edit} canLock={!spot?.isWaiting} />}
    </RoomPanel>
  );
}
