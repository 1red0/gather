"use client";

import { useState } from "react";

import { lastView, rememberView, type LastView } from "./last-view";

/**
 * What the seating page shows, remembered on this device. The switches show only
 * after the tables load, so what the server draws is never seen. `asked` goes
 * first, for this visit.
 */
export function useTablesView(asked?: LastView) {
  const [shows, setShows] = useState<LastView>(() => asked ?? lastView());
  const show = (change: Partial<LastView>) => {
    setShows((now) => ({ ...now, ...change }));
    rememberView(change);
  };
  return [shows, show] as const;
}
