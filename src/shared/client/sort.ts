import { currentLang } from "@/shared/i18n";

/** One column at a time: a new column replaces the previous sort. */
export type SortState = { field: string; dir: "asc" | "desc" } | null;

/** A click on a column header: ascending, then descending, then back to the list's own order. */
export function nextSort(current: SortState, field: string): SortState {
  if (current?.field !== field) return { field, dir: "asc" };
  return current.dir === "asc" ? { field, dir: "desc" } : null;
}

const isEmpty = (value: unknown) => value == null || value === "" || (typeof value === "number" && Number.isNaN(value));

/** Numbers by size, true before false, text alphabetically (Romanian letters, "2" before "10"). Empty values compare as equal here. */
export function compareValues(left: unknown, right: unknown): number {
  if (typeof left === "number" && typeof right === "number") return left - right;
  if (typeof left === "boolean" && typeof right === "boolean") return Number(right) - Number(left);
  return String(left).localeCompare(String(right), currentLang(), { numeric: true, sensitivity: "base" });
}

/**
 * The items in the chosen order, or as they were when nothing is chosen.
 * Empty values always go last, whichever way; ties keep their order.
 */
export function sortItems<T>(items: readonly T[], sort: SortState, valueOf: (item: T, field: string) => unknown): T[] {
  if (!sort) return [...items];
  const sign = sort.dir === "asc" ? 1 : -1;
  return items
    .map((item, index) => ({ item, index, value: valueOf(item, sort.field) }))
    .sort((left, right) => {
      const leftEmpty = isEmpty(left.value);
      const rightEmpty = isEmpty(right.value);
      if (leftEmpty || rightEmpty) return Number(leftEmpty) - Number(rightEmpty) || left.index - right.index;
      return sign * compareValues(left.value, right.value) || left.index - right.index;
    })
    .map(({ item }) => item);
}
