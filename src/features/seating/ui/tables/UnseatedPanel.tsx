import { useState } from "react";

import { t, tn } from "@/shared/i18n";
import { SearchBox } from "@/shared/ui/SearchBox";

import type { GuestDrop } from "../../hooks/useGuestDrop";
import type { SeatingData } from "../../hooks/useSeating";
import { isWaiting, matchingParties, seatsNeeded, type RsvpFilter } from "../../model/seating";
import { PartyChip } from "./PartyChip";

const RSVP_FILTERS: Array<[RsvpFilter, string]> = [
  ["all", "All"],
  ["yes", "Coming"],
  ["pending", "Awaiting reply"],
];

const RsvpFilters = ({ value, onPick }: { value: RsvpFilter; onPick: (value: RsvpFilter) => void }) => (
  <div className="filter-chips" role="radiogroup" aria-label={t("Filter by RSVP")}>
    {RSVP_FILTERS.map(([filter, label]) => (
      <button key={filter} type="button" role="radio" aria-checked={value === filter} onClick={() => onPick(filter)}>
        {t(label)}
      </button>
    ))}
  </div>
);

/** The guests without a table. Dropping someone here takes them from theirs. */
export function UnseatedPanel({
  seating: { parties, selected, toggleParty },
  drop,
  canEdit,
}: {
  seating: SeatingData;
  drop: GuestDrop;
  canEdit: boolean;
}) {
  const [search, setSearch] = useState("");
  const [rsvp, setRsvp] = useState<RsvpFilter>("all");
  const waiting = parties.filter(isWaiting);
  const shown = matchingParties(waiting, search.trim(), rsvp);
  const declined = parties.filter((party) => party.tableId === null && party.declined).length;
  const isFiltered = search.trim() !== "" || rsvp !== "all";
  return (
    <aside
      className={`unseated-panel no-print${drop.over === "unseated" ? " is-drop-target" : ""}`}
      aria-label={t("Guests without a table")}
      {...drop.dropProps("unseated", null)}
    >
      <div className="unseated-heading">
        <h2>{t("Not seated")}</h2>
        <span className="count-pill">{seatsNeeded(waiting)}</span>
      </div>
      <RsvpFilters value={rsvp} onPick={setRsvp} />
      <SearchBox label={t("Find a guest")} placeholder={t("Find a guest...")} value={search} onChange={setSearch} />
      <div className="party-list">
        {shown.map((party) => (
          <PartyChip
            key={party.key}
            party={party}
            selected={selected?.key === party.key}
            onSelect={toggleParty}
            readOnly={!canEdit}
          />
        ))}
        {shown.length === 0 && (
          <p className="panel-empty">
            {isFiltered ? t("No unseated guest matches.") : t("Everyone who is coming has a seat.")}
          </p>
        )}
      </div>
      {declined > 0 && (
        <p className="panel-note">
          {tn(declined, "{n} declined invitation not shown.", "{n} declined invitations not shown.")}
        </p>
      )}
    </aside>
  );
}
