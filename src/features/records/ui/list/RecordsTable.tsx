import { Fragment, useRef } from "react";

import { nextSort } from "@/shared/client/sort";
import { useFocusInList } from "@/shared/hooks/useFocusPlace";
import { t } from "@/shared/i18n";
import { SortHeader } from "@/shared/ui/Sortable";

import type { ListView } from "../../hooks/useListView";
import { monthHeadings } from "../../model/task-list";
import { RecordRow, type RowsProps } from "./RecordRow";
import { RowGroups } from "./RowGroups";

/** The records on this page of the list; cards on a phone (tables.css). */
export function RecordsTable({ view, ...rows }: RowsProps & { view: ListView }) {
  const { config } = rows;
  const { sort } = view.choice;
  const table = useRef<HTMLTableElement>(null);
  useFocusInList(table);
  const headings = config.key === "tasks" ? monthHeadings(view.found, view.choice) : null;
  return (
    <div className="table-scroll">
      <table
        ref={table}
        className={`records-table records-${config.key}${config.key === "venues" ? " venue-table" : ""}`}
      >
        <thead>
          <tr>
            {config.columns.map(([field, label]) => (
              <SortHeader
                key={field}
                field={field}
                label={label}
                sort={sort}
                onToggle={(column) => view.change({ sort: nextSort(sort, column) })}
              />
            ))}
            <th scope="col">{t("Actions")}</th>
          </tr>
        </thead>
        <RowGroups
          records={view.page.items}
          row={(record) => (
            <Fragment key={record.id}>
              {headings?.has(record.id) && (
                <tr className="row-heading">
                  <th colSpan={config.columns.length + 1} scope="colgroup">
                    {headings.get(record.id)}
                  </th>
                </tr>
              )}
              <RecordRow {...rows} pointedId={view.pointedId} staying={view.staying} record={record} />
            </Fragment>
          )}
        />
      </table>
    </div>
  );
}
