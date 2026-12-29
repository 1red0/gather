/**
 * Sorting a table by one column: ascending, descending, then the list's own
 * order; a new column replaces the previous sort.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { nextSort, sortItems } from "@/shared/client/sort";
import { DEFAULT_LANG, setCurrentLang } from "@/shared/i18n";

beforeAll(() => setCurrentLang("ro"));
afterAll(() => setCurrentLang(DEFAULT_LANG));

const rows = [
  { id: 1, name: "Ștefan", price: 100 },
  { id: 2, name: "ana", price: null },
  { id: 3, name: "Bogdan", price: 20 },
  { id: 4, name: "", price: 3 },
  { id: 5, name: "Andrei", price: 20 },
];
const value = (row: (typeof rows)[number], field: string) => row[field as "name" | "price"];
const ids = (list: typeof rows) => list.map((row) => row.id);

describe("table sorting", () => {
  it("cycles a column ascending, descending, then off, and a new column replaces the old one", () => {
    expect(nextSort(null, "name")).toEqual({ field: "name", dir: "asc" });
    expect(nextSort({ field: "name", dir: "asc" }, "name")).toEqual({ field: "name", dir: "desc" });
    expect(nextSort({ field: "name", dir: "desc" }, "name")).toBeNull();
    expect(nextSort({ field: "name", dir: "desc" }, "price")).toEqual({ field: "price", dir: "asc" });
  });

  it("sorts text alphabetically in Romanian, ignoring case, with empty values last either way", () => {
    expect(ids(sortItems(rows, { field: "name", dir: "asc" }, value))).toEqual([2, 5, 3, 1, 4]);
    expect(ids(sortItems(rows, { field: "name", dir: "desc" }, value))).toEqual([1, 3, 5, 2, 4]);
  });

  it("sorts numbers by size, keeps ties in their order, and leaves the list as it was without a sort", () => {
    expect(ids(sortItems(rows, { field: "price", dir: "asc" }, value))).toEqual([4, 3, 5, 1, 2]);
    expect(ids(sortItems(rows, { field: "price", dir: "desc" }, value))).toEqual([1, 3, 5, 4, 2]);
    expect(ids(sortItems(rows, null, value))).toEqual([1, 2, 3, 4, 5]);
  });

  it("orders numbers inside text naturally", () => {
    const tables = [{ name: "Masa 10" }, { name: "Masa 2" }];
    expect(sortItems(tables, { field: "name", dir: "asc" }, (row) => row.name).map((row) => row.name)).toEqual([
      "Masa 2",
      "Masa 10",
    ]);
  });
});
