"use client";

import { useMemo, useState } from "react";

import type { ApiRecord } from "@/shared/client/api";

import { activeFilterCount } from "../model/filters";
import { chosenRecords, EVERYTHING, filtersOf, type ListChoice } from "../model/list-view";
import type { ResourceKey } from "../model/resource-config";
import { resource } from "../model/resources";
import { useOpenedFilters } from "./useOpenedFilters";
import { usePages } from "./usePages";
import { useResource } from "./useResource";

const nameOfView = ({ search, category, filters, sort }: ListChoice) =>
  JSON.stringify([search.trim(), category, filters, sort]);

/** What of a list is on the screen: searched, filtered, sorted, and one page of it. */
export function useListView(resourceKey: ResourceKey, records: ApiRecord[]) {
  const opened = useOpenedFilters(resourceKey);
  const [picked, setPicked] = useState<ListChoice | null>(null);
  const choice = picked ?? opened;
  const change = (some: Partial<ListChoice>) => setPicked((current) => ({ ...(current ?? opened), ...some }));
  const found = useMemo(() => chosenRecords(records, resource(resourceKey), choice), [records, resourceKey, choice]);
  const { frame, pointOut, ...pages } = usePages(found, nameOfView(choice), resourceKey === "guests");

  const filters = filtersOf(useResource(resourceKey));
  return {
    frame,
    view: {
      choice,
      change,
      setFilter: (key: string, value: string) => change({ filters: { ...choice.filters, [key]: value } }),
      filters,
      activeFilters: activeFilterCount(filters, choice.filters),
      /** The records on all its pages. */
      found,
      total: found.length,
      ...pages,
      /** Goes to a record in the whole list, which may still be loading. */
      showRecord: (id: number) => {
        setPicked(EVERYTHING);
        pointOut(id, nameOfView(EVERYTHING));
      },
    },
  };
}

export type ListView = ReturnType<typeof useListView>["view"];
