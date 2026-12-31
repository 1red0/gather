"use client";

import { useState } from "react";

import type { Ceremony } from "@/shared/domain/enums";
import type { Guest } from "@/shared/domain/records";

import { useUnsaved } from "@/shared/hooks/useUnsaved";

import { attending, idsKey, toggleWithPartner, withAll } from "../model/ceremony-guests";

/** Who is ticked for a ceremony; starts over from the stored list when that changes (after saving, or an edit elsewhere). */
export function useCeremonyPicks(guests: Guest[], ceremony: Ceremony) {
  const stored = attending(guests, ceremony);
  const storedKey = idsKey(stored);
  const [picked, setPicked] = useState<ReadonlySet<number>>(stored);
  const [lastStored, setLastStored] = useState(storedKey);
  if (storedKey !== lastStored) {
    setLastStored(storedKey);
    setPicked(stored);
  }
  const changed = storedKey !== idsKey(picked);
  useUnsaved(changed);
  return {
    picked,
    changed,
    toggle: (guest: Guest) => setPicked((current) => toggleWithPartner(current, guest, guests)),
    tickAll: (some: Guest[], ticked: boolean) => setPicked((current) => withAll(current, some, ticked, guests)),
  };
}
