"use client";

import { useEffect, useState, type RefObject } from "react";

import { isSame, itemKey, type Item } from "../model/room/items";
import { focusItem } from "./usePlanFocus";
import type { SeatingTab } from "./useTablesView";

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

const overlap = (a: DOMRect, b: DOMRect) =>
  a.right > b.left && a.left < b.right && a.bottom > b.top && a.top < b.bottom;

/**
 * The table or room item whose panel is open. It stays in sight next to the
 * panel: on a phone the page scrolls it above the sheet; on a computer the
 * panel moves to the other side when it would cover it. Opened with the
 * keyboard, the panel takes focus, and closing it gives the focus back. On a
 * phone, going to the other tab closes it.
 */
export function useSelectedItem(
  svg: RefObject<SVGSVGElement | null>,
  panel: RefObject<HTMLElement | null>,
  tab: SeatingTab,
) {
  const [selected, setSelected] = useState<Selected | null>(null);
  const [openedOn, setOpenedOn] = useState(tab);
  if (openedOn !== tab) {
    setOpenedOn(tab);
    setSelected(null);
  }
  const [panelLeft, setPanelLeft] = useState(false);

  useEffect(() => {
    const sheet = panel.current;
    const item = selected && svg.current?.querySelector(`[data-item="${itemKey(selected)}"]`);
    if (!sheet || !item) return;
    if (selected.byKeyboard) sheet.focus({ preventScroll: true });
    const style = getComputedStyle(sheet);
    if (style.position === "fixed") {
      scrollAbove(sheetTop(sheet, style.bottom), item.getBoundingClientRect());
      return;
    }
    const frame = requestAnimationFrame(() => {
      if (overlap(item.getBoundingClientRect(), sheet.getBoundingClientRect())) setPanelLeft((left) => !left);
    });
    return () => cancelAnimationFrame(frame);
  }, [selected, svg, panel]);

  useEffect(() => {
    const sheet = panel.current;
    if (!selected || !sheet) return;
    const onKey = ({ key }: KeyboardEvent) => {
      if (key !== "Escape") return;
      giveFocusBack(sheet, svg.current, selected);
      setSelected(null);
    };
    sheet.addEventListener("keydown", onKey);
    return () => sheet.removeEventListener("keydown", onKey);
  }, [selected, panel, svg]);

  return {
    selected,
    panelLeft,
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
