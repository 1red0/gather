"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";

import { hasPopup } from "@/shared/client/back-button";

/** Browsers refuse too many changes of the address in a row, as while someone is typing. */
const WAIT = 300;

/** Later than the router, which changes the address while the next page is being drawn. */
function onAddress(changed: () => void) {
  const later = () => void setTimeout(changed);
  window.addEventListener("popstate", later);
  // A link to the page that is open already; older browsers without this keep what was chosen.
  const { navigation } = window as Partial<Pick<Window, "navigation">>;
  navigation?.addEventListener("currententrychange", later);
  return () => {
    window.removeEventListener("popstate", later);
    navigation?.removeEventListener("currententrychange", later);
  };
}

const endOfAddress = () => `${window.location.search}${window.location.hash}`;

/**
 * Keeps the end of the page's address as what is shown (null while that isn't known yet). `open` is told when it became
 * another one: as the page opens, and when a link leads to the same page.
 */
export function useListAddress(shown: string | null, open: (address: string) => void): void {
  const path = usePathname();
  const [known, setKnown] = useState("");
  // On the way to another page, its address says nothing about this list.
  const address = useSyncExternalStore(
    onAddress,
    () => (window.location.pathname === path ? endOfAddress() : known),
    () => "",
  );
  if (address !== known) {
    setKnown(address);
    if (address !== shown) open(address);
  }

  useEffect(() => {
    if (shown === null || shown === known) return;
    const timer = setInterval(() => {
      // An open popup has its own step in the browser's history, which goes by the page's address.
      if (hasPopup()) return;
      clearInterval(timer);
      if (window.location.pathname !== path) return;
      window.history.replaceState(null, "", `${path}${shown}`);
      setKnown(endOfAddress());
    }, WAIT);
    return () => clearInterval(timer);
  }, [shown, known, path]);
}
