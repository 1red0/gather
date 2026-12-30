"use client";

import { useEffect, useState } from "react";

/** Brings the payment that the address names into view, once the table is there; answers with its anchor. */
export function useLinkedLine(): string | null {
  const [linked] = useState(() => (typeof window === "undefined" ? null : window.location.hash.slice(1) || null));
  useEffect(() => {
    if (linked) document.getElementById(linked)?.scrollIntoView({ block: "center" });
  }, [linked]);
  return linked;
}
