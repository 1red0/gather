import { choiceLabel } from "@/features/records/model/choices";
import type { SeatingTable } from "@/shared/domain/records";
import { t, tn } from "@/shared/i18n";
import { NavIcon } from "@/shared/ui/Icons";

import type { LoadedSeating } from "../../hooks/useSeating";
import type { RoomChanges } from "../../hooks/useRoomChanges";
import { tableShape } from "../../model/room/table-size";
import { partyNames, seatsTaken, tableTitle, type Party } from "../../model/seating";
import { RoomPanel, type PanelFrame } from "./RoomPanel";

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

const TurnButton = ({ arrow, text, onClick }: { arrow: string; text: string; onClick: () => void }) => (
  <button className="button button-secondary room-turn" type="button" onClick={onClick} aria-label={text} title={text}>
    {arrow}
  </button>
);

interface EditProps {
  table: SeatingTable;
  changes: RoomChanges;
  onEdit: (table: SeatingTable) => void;
}

function TableActions({ table, changes, onEdit }: EditProps) {
  const shape = tableShape(table);
  return (
    <div className="room-panel-actions">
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
  frame,
  ...edit
}: EditProps & { seating: LoadedSeating; canEdit: boolean; frame: PanelFrame }) {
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
      {canEdit && <TableActions {...edit} />}
    </RoomPanel>
  );
}
