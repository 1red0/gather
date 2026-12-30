import { useSyncExternalStore } from "react";

/** Where lists turn from tables into cards (tables.css). */
const CARDS = "(max-width: 900px)";

function onChange(then: () => void) {
  const query = window.matchMedia(CARDS);
  query.addEventListener("change", then);
  return () => query.removeEventListener("change", then);
}

/** Whether the screen is narrow enough for lists to show as cards. */
export const useCards = (): boolean =>
  useSyncExternalStore(
    onChange,
    () => window.matchMedia(CARDS).matches,
    () => false,
  );
