"use client";

import { useState } from "react";

import type { LastView } from "./last-view";
import { useTablesView } from "./useTablesView";

/** The table in the page's address (/seating?table=9), as a guest's card links to it. */
function tableAsked(): { id: number } | null {
  const id = Number(new URLSearchParams(window.location.search).get("table"));
  return id ? { id } : null;
}

/**
 * What the seating page shows once its tables are here (before that, the address
 * may still be the page's that led here), and the table it brings into view. With nobody
 * invited yet, a phone starts with the tables instead of an empty list of guests.
 */
export function useSeatingView(hasGuests: boolean) {
  const [shown, setShown] = useState(tableAsked);
  const [isPicked, setIsPicked] = useState(shown !== null);
  const [shows, show] = useTablesView(shown ? { view: "plan", tab: "tables" } : undefined);
  const pick = (change: Partial<LastView>) => {
    setIsPicked(true);
    show(change);
  };
  return {
    view: shows.view,
    tab: isPicked || hasGuests ? shows.tab : "tables",
    shown,
    /** Goes there; what was brought into view before is let go of. */
    pick: (change: Partial<LastView>) => {
      setShown(null);
      pick(change);
    },
    /** Someone picked among those without a table goes on to the tables. */
    toTables: () => pick({ tab: "tables" }),
    showTable: (id: number, change: Partial<LastView> = {}) => {
      setShown({ id });
      pick({ ...change, tab: "tables" });
    },
  } as const;
}

export type SeatingView = ReturnType<typeof useSeatingView>;
