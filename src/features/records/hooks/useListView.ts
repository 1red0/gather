"use client";

import { useMemo, useState } from "react";

import { activeFilterCount } from "../model/filters";
import { addressOf, listIn } from "../model/list-address";
import { chosenRecords, EVERYTHING, filtersOf, withStaying, type ListChoice } from "../model/list-view";
import type { ResourceKey } from "../model/resource-config";
import { resource } from "../model/resources";
import { useListAddress } from "./useListAddress";
import { usePages } from "./usePages";
import { useResource } from "./useResource";
import type { ResourceList } from "./useResourceList";
import { useStaying } from "./useStaying";

const nameOfView = ({ search, category, filters, sort }: ListChoice) =>
  JSON.stringify([search.trim(), category, filters, sort]);

/** What of a list is on the screen: searched, filtered, sorted, and one page of it. The page's address says it too. */
export function useListView(resourceKey: ResourceKey, { listed: records, loading }: ResourceList) {
  const [choice, setChoice] = useState<ListChoice>(EVERYTHING);
  const change = (some: Partial<ListChoice>) => setChoice((current) => ({ ...current, ...some }));
  const { was, keep } = useStaying(records, nameOfView(choice));
  const { found, staying } = useMemo(
    () => withStaying(records, was, (some) => chosenRecords(some, resource(resourceKey), choice)),
    [records, was, resourceKey, choice],
  );
  const { frame, pointOut, openPage, ...pages } = usePages(found, nameOfView(choice), resourceKey === "guests");

  const config = useResource(resourceKey);
  useListAddress(loading ? null : addressOf({ choice, page: pages.page.page }, config), (address) => {
    const opened = listIn(address, resource(resourceKey));
    setChoice(opened.choice);
    openPage(nameOfView(opened.choice), opened.page);
  });

  const filters = filtersOf(config);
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
      /** Those that no longer fit what was chosen, and are only here until something else is. */
      staying,
      /** Keeps these records where they are, whatever becomes of them. */
      keep,
      total: found.length,
      /** How many of them are what was chosen. */
      fitting: found.length - staying.size,
      ...pages,
      /** Goes to a record in the whole list, which may still be loading. */
      showRecord: (id: number) => {
        setChoice(EVERYTHING);
        pointOut(id, nameOfView(EVERYTHING));
      },
    },
  };
}

export type ListView = ReturnType<typeof useListView>["view"];
