"use client";

import { useState } from "react";

/** The tables as cards, or on a plan of the room. */
export type TablesView = "list" | "plan";

/** Phones show the guests without a table or the tables, one at a time. */
export type SeatingTab = "guests" | "tables";

const STORED_AS = "gather.tablesView";

function storedView(): TablesView {
  try {
    return typeof window !== "undefined" && window.localStorage.getItem(STORED_AS) === "plan" ? "plan" : "list";
  } catch {
    return "list";
  }
}

function storeView(view: TablesView): void {
  try {
    window.localStorage.setItem(STORED_AS, view);
  } catch {
    // Private browsing may refuse storage; the choice then lasts for this visit.
  }
}

/** Remembered on this device. The switch shows only after the tables load, so the server's "list" is never seen. `asked` goes first, for this visit. */
export function useTablesView(asked?: TablesView) {
  const [view, setView] = useState<TablesView>(() => asked ?? storedView());
  const choose = (next: TablesView) => {
    setView(next);
    storeView(next);
  };
  return [view, choose] as const;
}
