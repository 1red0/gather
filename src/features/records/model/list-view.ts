import { weddingPartyFirst } from "@/features/guests/model/pairs";
import { isOneOf } from "@/features/tasks/model/assignees";
import type { ApiRecord } from "@/shared/client/api";
import { sortItems, type SortState } from "@/shared/client/sort";
import type { ShownGuest, Task } from "@/shared/domain/records";

import { applyFilters, LIST_FILTERS, type FilterState, type ListFilter } from "./filters";
import { recordMatches } from "./list-search";
import { sortValue } from "./record-text";
import type { ResourceConfig } from "./resource-config";

/** What somebody chose to see of a list. */
export interface ListChoice {
  search: string;
  /** The value of the list's one category dropdown; "" for all. */
  category: string;
  filters: FilterState;
  sort: SortState;
}

export const EVERYTHING: ListChoice = { search: "", category: "", filters: {}, sort: null };

const GIFT = "gift_amount";

/** The filters of a list that has several. Built on each call so the labels follow the chosen language. */
export const filtersOf = ({ key, fields }: ResourceConfig): ListFilter[] => {
  const seesGifts = fields.some((field) => field.name === GIFT);
  return (LIST_FILTERS[key]?.() ?? []).filter((filter) => seesGifts || filter.key !== GIFT);
};

/** The filters a link opens the list with, by their own names: "?rsvp_status=pending". Anything else in it is left out. */
export function filtersIn(address: string, config: ResourceConfig): FilterState {
  const asked = new URLSearchParams(address);
  return Object.fromEntries(
    filtersOf(config).flatMap(({ key }) => (asked.get(key) ? [[key, asked.get(key) ?? ""]] : [])),
  );
}

/** The tasks of whoever was chosen. */
const tasksOf = (tasks: ApiRecord[], { assignee }: FilterState): ApiRecord[] =>
  assignee ? tasks.filter((task) => isOneOf(task as Task, assignee)) : tasks;

/** The records to list, in order. */
export function chosenRecords(records: ApiRecord[], config: ResourceConfig, choice: ListChoice): ApiRecord[] {
  const { category, filters, sort } = choice;
  const query = choice.search.trim();
  const matching = records.filter(
    (record) =>
      (!query || recordMatches(record, config, query)) &&
      (!category || !config.filter || record[config.filter] === category),
  );
  if (config.key === "tasks") return sortItems(tasksOf(matching, filters), sort, sortValue);
  if (config.key !== "guests") return sortItems(matching, sort, sortValue);
  const found = applyFilters(matching as ShownGuest[], filtersOf(config), filters);
  // The wedding party opens the guest list, unless a search or a sorted column sets the order.
  return sortItems(query ? found : weddingPartyFirst(found), sort, sortValue);
}
