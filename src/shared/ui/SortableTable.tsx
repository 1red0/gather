"use client";

import type { ReactNode } from "react";

import { PhoneSort, SortHeader, type useSort } from "./Sortable";

/** A table of figures that sorts by one column at a time. Without rows it says `empty` instead. */
export function SortableTable({
  columns,
  sorting,
  className = "",
  empty,
  children,
}: {
  columns: ReadonlyArray<readonly [field: string, label: string]>;
  sorting: ReturnType<typeof useSort>;
  className?: string;
  empty: string;
  /** The rows. */
  children: ReactNode[];
}) {
  return (
    <>
      <PhoneSort columns={columns} sort={sorting.sort} onChange={sorting.setSort} />
      <div className="table-scroll">
        <table className={`records-table expense-table ${className}`}>
          <thead>
            <tr>
              {columns.map(([field, label]) => (
                <SortHeader key={field} field={field} label={label} sort={sorting.sort} onToggle={sorting.toggle} />
              ))}
            </tr>
          </thead>
          <tbody>
            {children.length ? (
              children
            ) : (
              <tr>
                <td colSpan={columns.length} className="empty-table-cell">
                  {empty}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
