"use client";

import { useEffect, useRef, useState } from "react";

import type { ApiRecord } from "@/shared/client/api";
import { pageOf, pageWith } from "@/shared/client/pages";

/** Guests shown at a time; the other lists are short and show everything. */
export const GUESTS_PER_PAGE = 25;

/** A page asked for by its number, or by a record on it, in one view of the list. */
interface Chosen {
  view: string;
  page?: number;
  recordId?: number;
}

/**
 * The page of a list that is shown. `view` names the search, filters and order
 * it is cut from: another one starts from its first page, and going back to it
 * goes back to the page before.
 */
export function usePages(found: ApiRecord[], view: string, inPages: boolean) {
  const [showAll, setShowAll] = useState(false);
  const [chosen, setChosen] = useState<Chosen>({ view });
  const frame = useRef<HTMLDivElement>(null);
  const size = inPages && !showAll ? GUESTS_PER_PAGE : Math.max(1, found.length);
  const { page: number = 1, recordId }: Partial<Chosen> = chosen.view === view ? chosen : {};
  const pointedId = found.some(({ id }) => id === recordId) ? recordId : undefined;

  useEffect(() => {
    if (pointedId === undefined) return;
    const row = frame.current?.querySelector(`[data-record="${pointedId}"]`);
    row?.scrollIntoView({ block: "center" });
    row?.querySelector<HTMLElement>("button, select, a")?.focus({ preventScroll: true });
  }, [chosen, pointedId]);

  function goToPage(page: number) {
    setChosen({ view, page });
    frame.current?.scrollIntoView({ block: "start" });
  }

  return {
    frame,
    page: pageOf(found, pointedId === undefined ? number : pageWith(found, pointedId, size), size),
    /** Whether the list is long enough to be shown in pages. */
    hasPages: inPages && found.length > GUESTS_PER_PAGE,
    goToPage,
    /** Shows a page of a view without moving to it, as when the page's address asks for it. */
    openPage: (inView: string, page: number) => setChosen({ view: inView, page }),
    toggleShowAll: () => {
      setShowAll(!showAll);
      goToPage(1);
    },
    /** The record that was pointed out, until another page or view is picked. */
    pointedId,
    pointOut: (id: number, inView: string) => {
      setShowAll(false);
      setChosen({ view: inView, recordId: id });
    },
  };
}
