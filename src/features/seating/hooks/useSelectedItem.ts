"use client";

import { useEffect, useState, type RefObject } from "react";

import { isSame, itemKey, type Item } from "../model/room/items";
import { focusItem } from "./usePlanFocus";
import type { SeatingTab } from "./last-view";

/** What the page asks the plan to show. */
export interface ShownOnPlan {
  tab: SeatingTab;
  /** The table someone looked for; a new object each time. */
  shown: { id: number } | null;
}

type Selected = Item & { byKeyboard: boolean };

/** Where the panel's top will be once it has slid in from the bottom of a phone's screen. */
const sheetTop = (panel: HTMLElement, bottom: string) =>
  window.innerHeight - (Number.parseFloat(bottom) || 0) - panel.offsetHeight;

function scrollAbove(top: number, item: DOMRect) {
  const hidden = item.bottom + 12 - top;
  if (hidden > 0) window.scrollBy({ top: hidden, behavior: "smooth" });
}

/** The keyboard goes from a panel that closes back to what it was about. */
function giveFocusBack(panel: HTMLElement | null, svg: SVGSVGElement | null, item: Item | null) {
  if (item && panel?.contains(document.activeElement)) focusItem(svg, item, { preventScroll: true });
}

/**
 * The table or room item whose panel is open. It stays in sight: on a phone the
 * page scrolls it above the sheet; elsewhere the panel is beside the plan. Opened with the
 * keyboard, the panel takes focus, and closing it gives the focus back. On a
 * phone, going to the other tab closes it.
 */
export function useSelectedItem(
  svg: RefObject<SVGSVGElement | null>,
  panel: RefObject<HTMLElement | null>,
  { tab, shown }: ShownOnPlan,
) {
  const [selected, setSelected] = useState<Selected | null>(null);
  const [openedOn, setOpenedOn] = useState(tab);
  if (openedOn !== tab) {
    setOpenedOn(tab);
    setSelected(null);
  }
  const [lastShown, setLastShown] = useState<ShownOnPlan["shown"]>(null);
  if (lastShown !== shown) {
    setLastShown(shown);
    if (shown) setSelected({ type: "table", id: shown.id, byKeyboard: true });
  }

  useEffect(() => {
    const sheet = panel.current;
    const item = selected && svg.current?.querySelector(`[data-item="${itemKey(selected)}"]`);
    if (!sheet || !item) return;
    if (selected.byKeyboard) sheet.focus({ preventScroll: true });
    // In the next frame, as a plan that just opened is still being measured.
    const frame = requestAnimationFrame(() => {
      const place = selected.byKeyboard ? "center" : "nearest";
      item.scrollIntoView({ block: place, inline: place });
      const style = getComputedStyle(sheet);
      if (style.position === "fixed") scrollAbove(sheetTop(sheet, style.bottom), item.getBoundingClientRect());
    });
    return () => cancelAnimationFrame(frame);
  }, [selected, svg, panel]);

  useEffect(() => {
    const sheet = panel.current;
    if (!selected || !sheet) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      giveFocusBack(sheet, svg.current, selected);
      setSelected(null);
    };
    sheet.addEventListener("keydown", onKey);
    return () => sheet.removeEventListener("keydown", onKey);
  }, [selected, panel, svg]);

  return {
    selected,
    /** Opens it and takes the keyboard to its panel. */
    open: (item: Item) => setSelected({ ...item, byKeyboard: true }),
    toggle: (item: Item, byKeyboard = false) =>
      setSelected((current) => (isSame(current, item) ? null : { ...item, byKeyboard })),
    clear: () => {
      giveFocusBack(panel.current, svg.current, selected);
      setSelected(null);
    },
  };
}
