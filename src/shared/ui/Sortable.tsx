"use client";

import { useState } from "react";

import { nextSort, type SortState } from "@/shared/client/sort";
import { t } from "@/shared/i18n";

/** The sort chosen for one table, and the header click that changes it. */
export function useSort() {
  const [sort, setSort] = useState<SortState>(null);
  return { sort, setSort, toggle: (field: string) => setSort((current) => nextSort(current, field)) };
}

/** A column header that sorts its table: ascending, descending, then the usual order. */
export function SortHeader({
  field,
  label,
  sort,
  onToggle,
  className,
}: {
  field: string;
  label: string;
  sort: SortState;
  onToggle: (field: string) => void;
  className?: string;
}) {
  const dir = sort?.field === field ? sort.dir : null;
  return (
    <th
      scope="col"
      className={className}
      aria-sort={dir === "asc" ? "ascending" : dir === "desc" ? "descending" : "none"}
    >
      <button
        type="button"
        className={`sort-header${dir ? " is-sorted" : ""}`}
        onClick={() => onToggle(field)}
        title={
          dir === "asc"
            ? t("Sorted ascending; click to sort descending")
            : dir === "desc"
              ? t("Sorted descending; click for the usual order")
              : t("Sort by this column")
        }
      >
        {label}
        <span className="sort-arrow" aria-hidden="true">
          {dir === "asc" ? "▲" : dir === "desc" ? "▼" : "↕"}
        </span>
      </button>
    </th>
  );
}

/** Phones hide the table headers (rows become cards), so they sort from this list instead. */
export function PhoneSort({
  columns,
  sort,
  onChange,
}: {
  columns: ReadonlyArray<readonly [field: string, label: string]>;
  sort: SortState;
  onChange: (sort: SortState) => void;
}) {
  const value = sort ? `${sort.field}:${sort.dir}` : "";
  return (
    <label className="filter-control phone-sort">
      <span className="visually-hidden">{t("Sort by")}</span>
      <select
        value={value}
        onChange={(event) => {
          const [field, dir] = event.target.value.split(":");
          onChange(field ? { field, dir: dir === "desc" ? "desc" : "asc" } : null);
        }}
      >
        <option value="">{t("Default sort")}</option>
        {columns.flatMap(([field, label]) => [
          <option key={`${field}:asc`} value={`${field}:asc`}>
            {t("{column}, ascending", { column: label })}
          </option>,
          <option key={`${field}:desc`} value={`${field}:desc`}>
            {t("{column}, descending", { column: label })}
          </option>,
        ])}
      </select>
    </label>
  );
}
