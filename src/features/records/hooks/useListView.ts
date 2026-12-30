"use client";

import { useMemo, useRef, useState } from "react";

import type { ApiRecord } from "@/shared/client/api";
import { pageOf } from "@/shared/client/pages";

import { activeFilterCount } from "../model/filters";
import { chosenRecords, filtersOf, type ListChoice } from "../model/list-view";
import type { ResourceKey } from "../model/resource-config";
import { resource } from "../model/resources";
import { useOpenedFilters } from "./useOpenedFilters";
import { useResource } from "./useResource";

/** Guests shown at a time; the other lists are short and show everything. */
export const GUESTS_PER_PAGE = 25;

/** What of a list is on the screen: searched, filtered, sorted, and one page of it. */
export function useListView(resourceKey: ResourceKey, records: ApiRecord[]) {
  const opened = useOpenedFilters(resourceKey);
  const [picked, setPicked] = useState<ListChoice | null>(null);
  const choice = picked ?? opened;
  const change = (some: Partial<ListChoice>) => setPicked((current) => ({ ...(current ?? opened), ...some }));
  const found = useMemo(() => chosenRecords(records, resource(resourceKey), choice), [records, resourceKey, choice]);

  // Another search, filter or order starts from its first page; clearing it goes back to the page before.
  const view = JSON.stringify([choice.search.trim(), choice.category, choice.filters, choice.sort]);
  const [showAll, setShowAll] = useState(false);
  const [chosenPage, setChosenPage] = useState({ view, page: 1 });
  const frame = useRef<HTMLDivElement>(null);
  const inPages = resourceKey === "guests";
  const page = pageOf(
    found,
    chosenPage.view === view ? chosenPage.page : 1,
    inPages && !showAll ? GUESTS_PER_PAGE : Math.max(1, found.length),
  );
  function goToPage(number: number) {
    setChosenPage({ view, page: number });
    frame.current?.scrollIntoView({ block: "start" });
  }

  const filters = filtersOf(useResource(resourceKey));
  return {
    frame,
    view: {
      choice,
      change,
      setFilter: (key: string, value: string) => change({ filters: { ...choice.filters, [key]: value } }),
      filters,
      activeFilters: activeFilterCount(filters, choice.filters),
      total: found.length,
      page,
      /** Whether the list is long enough to be shown in pages. */
      hasPages: inPages && found.length > GUESTS_PER_PAGE,
      goToPage,
      toggleShowAll: () => {
        setShowAll(!showAll);
        goToPage(1);
      },
    },
  };
}

export type ListView = ReturnType<typeof useListView>["view"];
