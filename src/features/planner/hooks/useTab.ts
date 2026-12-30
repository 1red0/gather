"use client";

import { useEffect } from "react";

import { noteWedding } from "@/shared/client/page-wedding";

import type { NavItem } from "../model/navigation";
import type { KnownAccount } from "./useAccount";

/** The browser's tab: its title in the current language, with the wedding's name for whoever has several, and which wedding it shows. */
export function useTab(pathname: string, page: NavItem | undefined, { wedding, severalWeddings }: KnownAccount): void {
  const site = wedding && severalWeddings ? wedding.name : "Gather";
  useEffect(() => {
    if (page) document.title = `${page.label} | ${site}`;
  }, [page, site]);

  useEffect(noteWedding, [pathname]);
  useEffect(() => {
    // The address may have changed without its path, such as a filter in it.
    window.addEventListener("pagehide", noteWedding);
    return () => window.removeEventListener("pagehide", noteWedding);
  }, []);
}
