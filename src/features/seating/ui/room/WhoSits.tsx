import { useState } from "react";

import type { SeatingTable } from "@/shared/domain/records";
import { t } from "@/shared/i18n";

import type { LoadedSeating } from "../../hooks/useSeating";
import { isPhone } from "../../hooks/usePlanSpace";
import { fittingParties } from "../../model/seat-moves";
import { freeSeats, matchingParties, partyNames } from "../../model/seating";
import { PartyList } from "../tables/PartyList";

interface AtTable {
  table: SeatingTable;
  seating: LoadedSeating;
}

/** For the guest who is picked: a seat here, or somebody's place when the table is full. */
export function SeatHere({ table, seating }: AtTable) {
  const { selected, isSwapping, busy, move, startSwap } = seating;
  if (!selected || selected.tableId === table.id) return null;
  const name = partyNames(selected);
  if (isSwapping) return <p className="room-swap-hint">{t("Pick who swaps seats with {name}.", { name })}</p>;
  if (freeSeats(seating.guests, table) < selected.seats)
    return (
      <button className="button button-secondary room-seat-here" type="button" onClick={startSwap}>
        {t("No room for {name}. Swap with someone?", { name })}
      </button>
    );
  return (
    <button
      className="button button-primary room-seat-here"
      type="button"
      disabled={busy}
      onClick={() => move(selected.holder.id, table.id)}
    >
      {t("Seat {name} here", { name })}
    </button>
  );
}

/** Everyone at the table. One who is tapped is picked, to be moved from here; on a phone the panel makes room for that. */
export function WhoSits({ table, seating, canEdit, onLeave }: AtTable & { canEdit: boolean; onLeave: () => void }) {
  return (
    <PartyList
      parties={seating.parties.filter(({ tableId }) => tableId === table.id)}
      selected={seating.selected}
      onPick={(party) => {
        seating.pickParty(party);
        if (isPhone()) onLeave();
      }}
      canEdit={canEdit}
      empty={t("Empty table")}
    />
  );
}

/** Those without a table who fit here, to seat one after another. */
export function SeatSomeone({ table, seating }: AtTable) {
  const [search, setSearch] = useState<string | null>(null);
  const fitting = fittingParties(seating.parties, table, seating.guests);
  if (!fitting.length || seating.selected) return null;
  if (search === null)
    return (
      <button className="button button-secondary room-seat-here" type="button" onClick={() => setSearch("")}>
        {t("+ Seat someone here")}
      </button>
    );
  return (
    <div className="room-seat-someone">
      <input
        type="search"
        aria-label={t("Find a guest")}
        placeholder={t("Find a guest...")}
        autoComplete="off"
        value={search}
        onChange={({ target }) => setSearch(target.value)}
      />
      <PartyList
        parties={matchingParties(fitting, search.trim(), "all")}
        selected={null}
        onPick={({ holder }) => seating.move(holder.id, table.id)}
        canEdit
        empty={t("No unseated guest matches.")}
      />
    </div>
  );
}
