import { useState } from "react";

import { t, tn } from "@/shared/i18n";

import type { LoadedSeating } from "../../hooks/useSeating";
import { freeSeats, partyNames, tableTitle, tableTitleById, type Party } from "../../model/seating";

interface BarProps {
  party: Party;
  seating: LoadedSeating;
}

function TablePicker({ party, seating, value, onPick }: BarProps & { value: string; onPick: (id: string) => void }) {
  return (
    <>
      <label className="visually-hidden" htmlFor="seat-picker">
        {t("Table")}
      </label>
      <select id="seat-picker" value={value} onChange={({ target }) => onPick(target.value)}>
        <option value="">{t("Choose a table…")}</option>
        {seating.tables
          .filter(({ id }) => id !== party.tableId)
          .map((table) => {
            const free = freeSeats(seating.guests, table);
            return (
              <option key={table.id} value={table.id} disabled={free < party.seats}>
                {tableTitle(table)} · {free > 0 ? tn(free, "{n} free seat", "{n} free seats") : t("full")}
              </option>
            );
          })}
      </select>
    </>
  );
}

const whereNow = ({ party, seating }: BarProps): string =>
  party.tableId === null
    ? `${t("Not seated")} · ${tn(party.seats, "needs {n} seat", "needs {n} seats")}`
    : t("Now at {table}", { table: tableTitleById(seating.tables, party.tableId) });

/** The guest being seated: choose their table, or take them from the one they have. */
export function SeatActionBar({ onPlan, ...bar }: BarProps & { onPlan: boolean }) {
  const { party, seating } = bar;
  const { busy, move, clearSelected } = seating;
  const [picked, setPicked] = useState("");
  return (
    <div
      className={`seat-action-bar no-print${onPlan ? " on-plan" : ""}`}
      role="region"
      aria-label={t("Seat the selected guest")}
    >
      <div className="seat-action-who">
        <strong>{partyNames(party)}</strong>
        <span className="seat-action-plan-hint">{t("Tap a table on the plan to seat them.")}</span>
        <span>{whereNow(bar)}</span>
      </div>
      <div className="seat-action-controls">
        <TablePicker {...bar} value={picked} onPick={setPicked} />
        <button
          className="button button-primary"
          type="button"
          disabled={busy || !picked}
          onClick={() => move(party.holder.id, Number(picked))}
        >
          {t("Seat")}
        </button>
        {party.tableId !== null && (
          <button
            className="button button-secondary"
            type="button"
            disabled={busy}
            onClick={() => move(party.holder.id, null)}
          >
            {t("Unseat")}
          </button>
        )}
        <button className="icon-button" type="button" aria-label={t("Cancel")} onClick={clearSelected}>
          ×
        </button>
      </div>
    </div>
  );
}
