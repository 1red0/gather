"use client";

import { type RefObject, useEffect, useRef } from "react";

/** Scrolls a menu to its open page's link, when it opens on one that is out of sight. `page`: which one is open; `links`: what they depend on. */
export function useInSight<T extends HTMLElement>(page: string | undefined, links: string | null): RefObject<T | null> {
  const menu = useRef<T>(null);
  useEffect(() => {
    const link = menu.current?.querySelector<HTMLElement>("[aria-current=page]");
    if (!menu.current || !link) return;
    const box = menu.current.getBoundingClientRect();
    const { top, bottom } = link.getBoundingClientRect();
    // Never scrollIntoView(): it would move the page too, where the menu waits beside the screen.
    if (bottom > box.bottom) menu.current.scrollTop += bottom - box.bottom + box.height / 3;
    else if (top < box.top) menu.current.scrollTop -= box.top - top + box.height / 3;
  }, [page, links]);
  return menu;
}
