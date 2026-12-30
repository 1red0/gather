"use client";

import { useEffect, useRef, type RefObject } from "react";

import { focusAgain, focusPlace, placeIn, type Place } from "@/shared/client/focus";

/** Once a popup or a bar is gone, focus is back on what opened it. Called before the popup takes the focus. */
export function useFocusBack(): void {
  const opener = useRef<Element | null>(null);
  useEffect(() => {
    opener.current ??= document.activeElement;
    // Later, as the browser takes the focus off what is removed only afterwards.
    return () => void setTimeout(() => focusAgain(opener.current));
  }, []);
}

/** What works on the row that someone was on: they are still at that row meanwhile. */
const ABOUT_THE_ROW = "dialog, [data-about-row]";

/** When the row of a list that someone is on is removed or moved, focus stays at that place of the list. */
export function useFocusInList(list: RefObject<Element | null>): void {
  const place = useRef<Place | null>(null);
  useEffect(() => {
    const note = ({ target }: Event) => {
      if (!(target instanceof Element) || target.closest(ABOUT_THE_ROW)) return;
      place.current = list.current && placeIn(list.current, target);
    };
    // A press on nothing in particular leaves the list as well.
    document.addEventListener("focusin", note);
    document.addEventListener("pointerdown", note);
    return () => {
      document.removeEventListener("focusin", note);
      document.removeEventListener("pointerdown", note);
    };
  }, [list]);
  // After every render, as any of them may be the one without the row.
  useEffect(() => {
    if (list.current && place.current) focusPlace(list.current, place.current);
  });
}
