"use client";

import { useState } from "react";

import { withPicked, type PickedParties, type Picking } from "../model/picked-parties";
import type { Party } from "../model/seating";

/** Who is picked, as they are now: a guest who was deleted or changed elsewhere meanwhile is no longer as they were. */
export function usePickedParties(parties: Party[]) {
  const [stored, setPicked] = useState<PickedParties | null>(null);
  const keys = stored?.parties.map(({ key }) => key) ?? [];
  const now = parties.filter(({ key }) => keys.includes(key));
  const picked = stored && now.length > 0 ? { ...stored, parties: now } : null;
  return {
    picked,
    pick: (party: Party, isAdding: boolean) => setPicked(withPicked(picked, party, isAdding)),
    /** Turns a way of picking on, or back off. */
    togglePicking: (picking: Picking) =>
      setPicked(picked && { ...picked, picking: picked.picking === picking ? "one" : picking }),
    clear: () => setPicked(null),
  };
}
