import { useRef, type ReactNode } from "react";

import { useFocusInList } from "@/shared/hooks/useFocusPlace";

import type { SeatingData } from "../../hooks/useSeating";
import type { Party } from "../../model/seating";
import { PartyChip } from "./PartyChip";

/** Guests at a table or without one; `empty` says why there are none. Once one is moved, the next has the focus. */
export function PartyList({
  parties,
  seating: { selected, toggleParty },
  canEdit,
  empty,
}: {
  parties: Party[];
  seating: SeatingData;
  canEdit: boolean;
  empty: ReactNode;
}) {
  const list = useRef<HTMLDivElement>(null);
  useFocusInList(list);
  return (
    <div className="party-list" ref={list}>
      {parties.map((party) => (
        <PartyChip
          key={party.key}
          party={party}
          selected={selected?.key === party.key}
          onSelect={toggleParty}
          readOnly={!canEdit}
        />
      ))}
      {parties.length === 0 && <p className="panel-empty">{empty}</p>}
    </div>
  );
}
