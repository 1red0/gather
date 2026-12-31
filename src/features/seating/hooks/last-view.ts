import type { Point } from "../model/room/types";

/** The tables as cards, or on a plan of the room. */
export type TablesView = "list" | "plan";

/** Phones show the guests without a table or the tables, one at a time. */
export type SeatingTab = "guests" | "tables";

/** How the seating page was last looked at. */
export interface LastView {
  view: TablesView;
  tab: SeatingTab;
  /** The plan's zoom, once somebody chose one, and the spot in its middle. */
  zoom?: number;
  spot?: Point;
}

const STORED_AS = "gather.tablesView";
const FIRST: LastView = { view: "list", tab: "guests" };

const isNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

function readSpot(spot: Partial<Point> | undefined): Pick<LastView, "spot"> {
  return isNumber(spot?.x) && isNumber(spot.y) ? { spot: { x: spot.x, y: spot.y } } : {};
}

/** What was stored, as far as it makes sense; it used to be only "list" or "plan". */
export function readView(stored: string | null): LastView {
  if (stored === "plan") return { ...FIRST, view: "plan" };
  try {
    const { view, tab, zoom, spot } = (JSON.parse(stored ?? "{}") ?? {}) as Partial<LastView>;
    return {
      view: view === "plan" ? "plan" : "list",
      tab: tab === "tables" ? "tables" : "guests",
      ...(isNumber(zoom) && { zoom }),
      ...readSpot(spot),
    };
  } catch {
    return FIRST;
  }
}

/** Remembered on this device. */
export function lastView(): LastView {
  try {
    return typeof window === "undefined" ? FIRST : readView(window.localStorage.getItem(STORED_AS));
  } catch {
    return FIRST;
  }
}

export function rememberView(change: Partial<LastView>): void {
  try {
    window.localStorage.setItem(STORED_AS, JSON.stringify({ ...lastView(), ...change }));
  } catch {
    // Private browsing may refuse storage; the page then opens as it does the first time.
  }
}
