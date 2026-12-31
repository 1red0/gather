"use client";

import { useEffect } from "react";

import type { NavItem } from "../model/navigation";
import type { KnownAccount } from "./useAccount";

/** The browser's tab: its title in the current language, with the wedding's name for whoever has several. */
export function useTab(page: NavItem | undefined, { wedding, severalWeddings }: KnownAccount): void {
  const site = wedding && severalWeddings ? wedding.name : "Gather";
  useEffect(() => {
    if (page) document.title = `${page.label} | ${site}`;
  }, [page, site]);
}
