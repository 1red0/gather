/**
 * What is chosen of a list, in the page's address: "?rsvp_status=pending&sort=-name&page=3#search=pop". So Back and a
 * reload show the same, and the link can be sent. What is typed in the search box may be a name or a phone number, and
 * whose tasks are shown is a name: they go after the "#", which browsers keep to themselves.
 */
import type { SortState } from "@/shared/client/sort";

import { EVERYTHING, filtersOf, type ListChoice } from "./list-view";
import type { ResourceConfig } from "./resource-config";

export interface OpenedList {
  choice: ListChoice;
  page: number;
}

/** The name of the list's one dropdown in the address; the parts of the to-do list go by "show". */
const categoryKey = ({ filter }: ResourceConfig) => filter ?? "show";

/** Whose tasks are shown. */
const WHOSE = "assignee";

function sortIn(asked: string | null, { columns }: ResourceConfig): SortState {
  const field = asked?.replace(/^-/, "");
  if (!asked || !field || !columns.some(([column]) => column === field)) return null;
  return { field, dir: asked.startsWith("-") ? "desc" : "asc" };
}

/** What a list opens with; what the address says that the list doesn't have is left out. */
export function listIn(address: string, config: ResourceConfig): OpenedList {
  const [query = "", hash = ""] = address.split("#");
  const asked = new URLSearchParams(query);
  const typed = new URLSearchParams(hash);
  const whose = config.key === "tasks" && typed.get(WHOSE);
  const page = Number(asked.get("page"));
  return {
    choice: {
      ...EVERYTHING,
      search: typed.get("search") ?? "",
      category: asked.get(categoryKey(config)) ?? "",
      filters: {
        ...Object.fromEntries(
          filtersOf(config).flatMap(({ key }) => (asked.get(key) ? [[key, asked.get(key) ?? ""]] : [])),
        ),
        ...(whose && { [WHOSE]: whose }),
      },
      sort: sortIn(asked.get("sort"), config),
    },
    page: Number.isInteger(page) && page > 0 ? page : 1,
  };
}

const startedWith = (mark: string, values: URLSearchParams) => (values.size > 0 ? `${mark}${values.toString()}` : "");

/** The end of the page's address for what is shown; empty for the whole list from its start. */
export function addressOf({ choice, page }: OpenedList, config: ResourceConfig): string {
  const { search, category, filters, sort } = choice;
  const query = new URLSearchParams(Object.entries(filters).filter(([key, value]) => value && key !== WHOSE));
  if (category) query.set(categoryKey(config), category);
  if (sort) query.set("sort", `${sort.dir === "desc" ? "-" : ""}${sort.field}`);
  if (page > 1) query.set("page", String(page));
  const typed = new URLSearchParams(search.trim() ? { search: search.trim() } : {});
  if (filters[WHOSE]) typed.set(WHOSE, filters[WHOSE]);
  return `${startedWith("?", query)}${startedWith("#", typed)}`;
}
