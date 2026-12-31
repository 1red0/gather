"use client";

import { useState } from "react";

import { type SettleChoice, settle, usualChoice } from "../model/settled-weddings";
import type { OwnAccount } from "@/shared/domain/own-account";

/** What is chosen for each of the person's weddings before their account is deleted. */
export function useSettledWeddings(weddings: OwnAccount["weddings"] = []) {
  const [changed, setChanged] = useState<Record<number, SettleChoice>>({});
  const choiceFor = (wedding: OwnAccount["weddings"][number]) => changed[wedding.id] ?? usualChoice(wedding);
  const settled = settle(weddings.map((wedding) => ({ wedding, choice: choiceFor(wedding) })));
  return {
    choiceFor,
    choose: (id: number, choice: SettleChoice) => setChanged((current) => ({ ...current, [id]: choice })),
    /** What to send; empty until all is chosen. */
    settled: settled ?? { leave_weddings: [], delete_weddings: [] },
    isReady: settled !== null,
    isDirty: Object.keys(changed).length > 0,
  };
}

export type Settling = ReturnType<typeof useSettledWeddings>;
