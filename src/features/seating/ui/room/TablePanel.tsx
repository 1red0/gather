import { choiceLabel } from "@/features/records/model/choices";
import type { SeatingTable } from "@/shared/domain/records";
import { t, tn } from "@/shared/i18n";
import { NavIcon } from "@/shared/ui/Icons";

import type { LoadedSeating } from "../../hooks/useSeating";
import type { RoomChanges } from "../../hooks/useRoomChanges";
import { isLocked } from "../../model/room/items";
import { tableShape } from "../../model/room/table-size";
import { partyNames, seatsTaken, tableTitle, type Party } from "../../model/seating";
import { RoomPanel, type PanelFrame } from "./RoomPanel";
import { TurnButton } from "./TurnButton";

function SeatHere({ table, seating, free }: { table: SeatingTable; seating: LoadedSeating; free: number }) {
  const { selected, busy, move } = seating;
  if (!selected || selected.tableId === table.id) return null;
  const isFull = free < selected.seats;
  return (
    <button
      className="button button-primary room-seat-here"
      type="button"
      disabled={busy || isFull}
      onClick={() => move(selected.holder.id, table.id)}
    >
      {isFull ? t("No room") : t("Seat {name} here", { name: partyNames(selected) })}
    </button>
  );
}

function WhoSits({ parties }: { parties: Party[] }) {
  if (!parties.length) return <p className="panel-empty">{t("Empty table")}</p>;
  return (
    <ul className="room-panel-guests">
      {parties.map((party) => (
        <li key={party.key}>
          {partyNames(party)}
          {party.children > 0 && (
            <span className="tag tag-children">{tn(party.children, "{n} child", "{n} children")}</span>
          )}
        </li>
      ))}
    </ul>
  );
}

interface EditProps {
  table: SeatingTable;
  changes: RoomChanges;
  onEdit: (table: SeatingTable) => void;
}

function ShapeActions({ table, changes }: Omit<EditProps, "onEdit">) {
  const shape = tableShape(table);
  return (
    <>
      <span className="segmented" role="radiogroup" aria-label={t("Shape")}>
        {(["round", "long"] as const).map((value) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={shape === value}
            onClick={() => {
              if (shape !== value) changes.reshapeTable(table, value);
            }}
          >
            {value === "round" ? t("Round") : t("Long")}
          </button>
        ))}
      </span>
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
function TableActions({ table, canLock, changes, onEdit }: EditProps & { canLock: boolean }) {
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
  canLock,
  frame,
  ...edit
}: EditProps & { seating: LoadedSeating; canEdit: boolean; canLock: boolean; frame: PanelFrame }) {
  const { table } = edit;
  const { capacity } = table;
  const taken = seatsTaken(seating.guests, table.id);
  const seats = t("{taken} of {capacity} seats taken", { taken, capacity });
  return (
    <RoomPanel
      frame={frame}
      title={tableTitle(table)}
      details={`${choiceLabel("table_type", table.table_type)} · ${seats}`}
    >
      {canEdit && <SeatHere table={table} seating={seating} free={capacity - taken} />}
      <WhoSits parties={seating.parties.filter(({ tableId }) => tableId === table.id)} />
      {canEdit && <TableActions {...edit} canLock={canLock} />}
    </RoomPanel>
  );
}
