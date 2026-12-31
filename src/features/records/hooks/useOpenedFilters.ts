"use client";

import { useMemo, useSyncExternalStore } from "react";

import { doNothing } from "@/shared/nothing";

import { EVERYTHING, filtersIn, type ListChoice } from "../model/list-view";
import type { ResourceKey } from "../model/resource-config";
import { resource } from "../model/resources";

const noSubscription = () => doNothing;

/** What a list shows as it opens: everything, or what the link to it asked for. The server's page doesn't know the address. */
export function useOpenedFilters(resourceKey: ResourceKey): ListChoice {
  const address = useSyncExternalStore(
    noSubscription,
    () => window.location.search,
    () => "",
  );
  return useMemo(() => ({ ...EVERYTHING, filters: filtersIn(address, resource(resourceKey)) }), [address, resourceKey]);
}
