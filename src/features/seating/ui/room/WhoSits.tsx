import { useState } from "react";

import type { SeatingTable } from "@/shared/domain/records";
import { t } from "@/shared/i18n";

import type { LoadedSeating } from "../../hooks/useSeating";
import { isPhone } from "../../hooks/usePlanSpace";
import { comingTo, namesOf } from "../../model/picked-parties";
import { fittingParties, noRoomText } from "../../model/seat-moves";
import { matchingParties, seatsNeeded } from "../../model/seating";
import { PartyList } from "../tables/PartyList";

interface AtTable {
  table: SeatingTable;
  seating: LoadedSeating;
}

/** For the guests who are picked: a seat here, or for one somebody's place when the table is full. */
export function SeatHere({ table, seating }: AtTable) {
  const { picked, busy, movePicked, togglePicking } = seating;
  const coming = comingTo(picked?.parties ?? [], table.id);
  if (!picked || !coming.length) return null;
  const name = namesOf(coming);
  if (picked.picking === "swap")
    return <p className="room-swap-hint">{t("Pick who swaps seats with {name}.", { name })}</p>;
  const noRoom = noRoomText(seatsNeeded(coming), table.id, seating);
  if (noRoom && picked.parties.length > 1) return <p className="room-swap-hint">{noRoom}</p>;
  if (noRoom)
    return (
      <button className="button button-secondary room-seat-here" type="button" onClick={() => togglePicking("swap")}>
        {t("No room for {name}. Swap with someone?", { name })}
      </button>
    );
  return (
    <button
      className="button button-primary room-seat-here"
      type="button"
      disabled={busy}
      onClick={() => movePicked(table.id)}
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
      picked={seating.picked}
      onPick={(party, isAdding) => {
        seating.pickParty(party, isAdding);
        if (isPhone() && seating.picked?.picking !== "several") onLeave();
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
  if (!fitting.length || seating.picked) return null;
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
        picked={null}
        onPick={({ holder }) => seating.move(holder.id, table.id)}
        canEdit
        empty={t("No unseated guest matches.")}
      />
    </div>
  );
}
