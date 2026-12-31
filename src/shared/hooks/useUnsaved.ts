"use client";

import { useEffect } from "react";

import { markUnsaved } from "@/shared/client/unsaved";

/** While `changed`, the page isn't loaded afresh by itself (`useFreshLoaded`). */
export function useUnsaved(changed: boolean): void {
  useEffect(() => (changed ? markUnsaved() : undefined), [changed]);
}
