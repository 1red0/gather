"use client";

import { useEffect, useState } from "react";

import type { HistoryAbout } from "@/shared/domain/history";

/** What the page is narrowed to; an empty text narrows nothing. */
export interface Narrowing {
  q: string;
  actor: string;
  about: HistoryAbout | "";
  /** A guest's id, from the link in their form (/history?guest=12). */
  guest: string;
}

const NOTHING: Narrowing = { q: "", actor: "", about: "", guest: "" };

const PAGE = 50;
/** So a name is looked for once, not at each letter. */
const TYPING_PAUSE = 300;

/** The text once the typing has stopped for a moment; at once when it is cleared. */
function useSettled(text: string): string {
  const [settled, setSettled] = useState(text);
  useEffect(() => {
    const waiting = setTimeout(() => setSettled(text), TYPING_PAUSE);
    return () => clearTimeout(waiting);
  }, [text]);
  return text === "" ? "" : settled;
}

/** What is searched for in the history, how much of it is shown, and the address that answers both. */
export function useHistoryFilter(guest: string) {
  const [narrowing, setNarrowing] = useState<Narrowing>({ ...NOTHING, guest });
  const [limit, setLimit] = useState(PAGE);
  const asked = { ...narrowing, q: useSettled(narrowing.q.trim().slice(0, 100)) };
  const filters = Object.entries(asked).filter(([, value]) => value !== "");
  const change = (some: Partial<Narrowing>) => {
    setLimit(PAGE);
    setNarrowing((current) => ({ ...current, ...some }));
  };
  return {
    narrowing,
    change,
    clear: () => change(NOTHING),
    isNarrowed: filters.length > 0,
    path: `/api/v1/history?${new URLSearchParams([["offset", "0"], ["limit", String(limit)], ...filters])}`,
    limit,
    showMore: () => setLimit((current) => current + PAGE),
  };
}

export type HistoryFilterState = ReturnType<typeof useHistoryFilter>;
