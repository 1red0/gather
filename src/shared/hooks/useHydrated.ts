import { useSyncExternalStore } from "react";
import { doNothing } from "@/shared/nothing";

const noSubscription = () => doNothing;

/**
 * False in the server's HTML, true once React runs in the browser. Password
 * forms keep their button disabled until then: the browser would otherwise
 * send the form by itself.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    noSubscription,
    () => true,
    () => false,
  );
}
