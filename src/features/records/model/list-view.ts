import { weddingPartyFirst } from "@/features/guests/model/pairs";
import { isOneOf } from "@/features/tasks/model/assignees";
import type { ApiRecord } from "@/shared/client/api";
import { sortItems, type SortState } from "@/shared/client/sort";
import type { ShownGuest, Task } from "@/shared/domain/records";

import { applyFilters, LIST_FILTERS, type FilterState, type ListFilter } from "./filters";
import { recordMatches } from "./list-search";
import { sortValue } from "./record-text";
import type { ResourceConfig } from "./resource-config";
import { byUrgency, isInPart } from "./task-list";

/** What somebody chose to see of a list. */
export interface ListChoice {
  search: string;
  /** The value of the list's one category dropdown, "" for all; for tasks, the part of the list (task-list.ts). */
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

/** The records with what was typed in the search box. */
export const searched = (records: ApiRecord[], config: ResourceConfig, search: string): ApiRecord[] =>
  search.trim() ? records.filter((record) => recordMatches(record, config, search)) : records;

/** The tasks of whoever was chosen. */
export const tasksOf = (tasks: ApiRecord[], { assignee }: FilterState): ApiRecord[] =>
  assignee ? tasks.filter((task) => isOneOf(task as Task, assignee)) : tasks;

/** The records to list, in order. */
export function chosenRecords(records: ApiRecord[], config: ResourceConfig, choice: ListChoice): ApiRecord[] {
  const { category, filters, sort } = choice;
  const query = choice.search.trim();
  const matching = searched(records, config, query).filter(
    (record) => !category || !config.filter || record[config.filter] === category,
  );
  if (config.key === "tasks") {
    const part = (tasksOf(matching, filters) as Task[]).filter((task) => isInPart(task, category)).sort(byUrgency);
    return sortItems<ApiRecord>(part, sort, sortValue);
  }
  if (config.key !== "guests") return sortItems(matching, sort, sortValue);
  const found = applyFilters(matching as ShownGuest[], filtersOf(config), filters);
  // The wedding party opens the guest list, unless a search or a sorted column sets the order.
  return sortItems(query ? found : weddingPartyFirst(found), sort, sortValue);
}

/** The records as they are listed while those changed from their rows stay where they were, whatever they are now. */
export function withStaying(
  records: ApiRecord[],
  was: ReadonlyMap<number, ApiRecord>,
  choose: (records: ApiRecord[]) => ApiRecord[],
): { found: ApiRecord[]; staying: ReadonlySet<number> } {
  const now = choose(records);
  if (was.size === 0) return { found: now, staying: new Set() };
  const byId = new Map(records.map((record) => [record.id, record]));
  const found = choose(records.map((record) => was.get(record.id) ?? record)).flatMap(({ id }) => byId.get(id) ?? []);
  const fitting = new Set(now.map(({ id }) => id));
  return { found, staying: new Set(found.map(({ id }) => id).filter((id) => !fitting.has(id))) };
}
