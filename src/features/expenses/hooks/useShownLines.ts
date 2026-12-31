"use client";

import { useRef, useState } from "react";

import { pageOf } from "@/shared/client/pages";
import { sortItems, type SortState } from "@/shared/client/sort";
import { useCards } from "@/shared/hooks/useCards";

import { lineAnchor, type PaymentLine } from "../model/payment-report";

/** What a column sorts by; a paid item has no due date to sort by. */
const sortValue = (line: PaymentLine, column: string) =>
  column === "due_date" && line.status === "paid" ? null : line[column as keyof PaymentLine];

/** How many payments are shown at a time. */
export const LINES_PER_PAGE = 25;

/**
 * The payments that are shown: a page of them, and on phones only what is still
 * to pay until the paid ones are asked for. The one that a reminder leads to is
 * always there.
 */
export function useShownLines(lines: PaymentLine[], sort: SortState, linked: string | null) {
  const cards = useCards();
  const frame = useRef<HTMLElement>(null);
  const isLinked = (line: PaymentLine) => lineAnchor(line) === linked;
  const [withPaid, setWithPaid] = useState(() => lines.some((line) => line.status === "paid" && isLinked(line)));
  const [showAll, setShowAll] = useState(false);
  const view = JSON.stringify(sort);
  const [chosen, setChosen] = useState<{ view: string; page: number } | null>(null);

  const paid = lines.filter((line) => line.status === "paid").length;
  const folds = cards && paid > 0 && paid < lines.length;
  const listed = folds && !withPaid ? lines.filter((line) => line.status !== "paid") : lines;
  const sorted = sortItems(listed, sort, sortValue);
  const size = showAll ? Math.max(1, sorted.length) : LINES_PER_PAGE;
  const linkedPage = Math.floor(Math.max(0, sorted.findIndex(isLinked)) / size) + 1;
  const { page } = chosen ?? { page: linkedPage };

  function goToPage(next: number) {
    setChosen({ view, page: next });
    frame.current?.scrollIntoView({ block: "start" });
  }

  return {
    frame,
    page: pageOf(sorted, chosen && chosen.view !== view ? 1 : page, size),
    total: sorted.length,
    hasPages: sorted.length > LINES_PER_PAGE,
    goToPage,
    toggleShowAll: () => {
      setShowAll(!showAll);
      goToPage(1);
    },
    /** The paid ones, when they are kept behind a button. */
    paid: folds ? { count: paid, shown: withPaid, toggle: () => setWithPaid(!withPaid) } : null,
  };
}
