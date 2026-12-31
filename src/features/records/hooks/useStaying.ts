"use client";

import { useState } from "react";

import type { ApiRecord } from "@/shared/client/api";

const NOBODY: ReadonlyMap<number, ApiRecord> = new Map();

/**
 * The records changed from their rows in this view, as they were: a guest answered for under "No answer yet", or a task
 * that was ticked, stays in place until something else is chosen, so that the next tap doesn't land on another one.
 */
export function useStaying(records: ApiRecord[], view: string) {
  const [stay, setStay] = useState({ view, was: NOBODY });
  return {
    was: stay.view === view ? stay.was : NOBODY,
    keep: (ids: number[]) =>
      setStay((current) => {
        const before = current.view === view ? current.was : NOBODY;
        const added = records.filter(({ id }) => ids.includes(id) && !before.has(id));
        return { view, was: new Map([...before, ...added.map((record) => [record.id, record] as const)]) };
      }),
  };
}
