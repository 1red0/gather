import { useSyncExternalStore } from "react";
import { doNothing } from "@/shared/nothing";

/** The page's `next` parameter: where to go after signing in, as the address has it. Read it with the helpers in domain/paths.ts, which only let paths of this site through. */
export const readNext = (): string | null => new URLSearchParams(window.location.search).get("next");

const noSubscription = () => doNothing;

/** The same for what a page shows; null until its script runs, as the page is prerendered without an address. */
export const useNext = (): string | null => useSyncExternalStore(noSubscription, readNext, () => null);
