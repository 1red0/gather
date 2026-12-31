import { useState } from "react";

import { t, tn } from "@/shared/i18n";
import { PlannerLink } from "@/shared/ui/PlannerLink";
import { SearchBox } from "@/shared/ui/SearchBox";

import type { GuestDrop } from "../../hooks/useGuestDrop";
import type { SeatingData } from "../../hooks/useSeating";
import { isWaiting, matchingParties, seatsNeeded, type Party, type RsvpFilter } from "../../model/seating";
import { MissingPartyTable } from "./MissingPartyTable";
import { PartyList } from "./PartyList";
import { SeatedMatches } from "./SeatedMatches";
import { RadioGroup } from "@/shared/ui/RadioGroup";

const RSVP_FILTERS: Array<[RsvpFilter, string]> = [
  ["all", "All"],
  ["yes", "Coming"],
  ["pending", "Awaiting reply"],
];

const RsvpFilters = ({ value, onPick }: { value: RsvpFilter; onPick: (value: RsvpFilter) => void }) => (
  <RadioGroup
    className="filter-chips"
    aria-label={t("Filter by RSVP")}
    chosen={value}
    onPick={onPick}
    options={RSVP_FILTERS.map(([filter, label]) => ({ value: filter, content: t(label) }))}
  />
);

const NobodyInvited = ({ canEdit }: { canEdit: boolean }) => (
  <p className="panel-empty">
    {t("No guests yet.")} {canEdit && <PlannerLink href="/guests">{t("Add them on the Guests page")}</PlannerLink>}
  </p>
);

/** The guests without a table; a search finds those who have one as well. Dropping someone here takes them from theirs. */
export function UnseatedPanel({
  seating,
  drop,
  canEdit,
  onPick,
  onShowTable,
}: {
  seating: SeatingData;
  drop: GuestDrop;
  canEdit: boolean;
  onPick: (party: Party, isAdding: boolean) => void;
  onShowTable: (id: number) => void;
}) {
  const { parties } = seating;
  const [search, setSearch] = useState("");
  const [rsvp, setRsvp] = useState<RsvpFilter>("all");
  const waiting = parties.filter(isWaiting);
  const shown = matchingParties(waiting, search.trim(), rsvp);
  const seated = search.trim()
    ? matchingParties(
        parties.filter(({ tableId }) => tableId !== null),
        search.trim(),
        rsvp,
      )
    : [];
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
        <span className="count-pill">{seatsNeeded(shown)}</span>
      </div>
      {canEdit && <MissingPartyTable seating={seating} />}
      {parties.length === 0 ? (
        <NobodyInvited canEdit={canEdit} />
      ) : (
        <>
          <RsvpFilters value={rsvp} onPick={setRsvp} />
          <SearchBox label={t("Find a guest")} placeholder={t("Find a guest...")} value={search} onChange={setSearch} />
          <div className="unseated-results">
            <PartyList
              parties={shown}
              picked={seating.picked}
              onPick={onPick}
              canEdit={canEdit}
              empty={isFiltered ? t("No unseated guest matches.") : t("Everyone who is coming has a seat.")}
            />
            <SeatedMatches parties={seated} tables={seating.tables} onShowTable={onShowTable} />
          </div>
        </>
      )}
      {declined > 0 && (
        <p className="panel-note">
          {tn(declined, "{n} declined invitation not shown.", "{n} declined invitations not shown.")}
        </p>
      )}
    </aside>
  );
}
