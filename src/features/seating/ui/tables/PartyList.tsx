import { useRef, type ReactNode } from "react";

import { useFocusInList } from "@/shared/hooks/useFocusPlace";

import { isPicked, type PickedParties } from "../../model/picked-parties";
import type { Party } from "../../model/seating";
import { PartyChip } from "./PartyChip";

/** Guests at a table or without one; `empty` says why there are none. Once one is moved, the next has the focus. */
export function PartyList({
  parties,
  picked,
  onPick,
  canEdit,
  empty,
}: {
  parties: Party[];
  picked: PickedParties | null;
  /** `isAdding`: beside who is picked already. */
  onPick: (party: Party, isAdding: boolean) => void;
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
          selected={isPicked(picked, party)}
          onSelect={onPick}
          readOnly={!canEdit}
        />
      ))}
      {parties.length === 0 && <p className="panel-empty">{empty}</p>}
    </div>
  );
}
