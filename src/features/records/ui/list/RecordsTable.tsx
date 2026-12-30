import { useRef } from "react";

import { nextSort } from "@/shared/client/sort";
import { useFocusInList } from "@/shared/hooks/useFocusPlace";
import { t } from "@/shared/i18n";
import { SortHeader } from "@/shared/ui/Sortable";

import type { ListView } from "../../hooks/useListView";
import { RecordRow, type RowsProps } from "./RecordRow";
import { RowGroups } from "./RowGroups";

/** The records on this page of the list; cards on a phone (tables.css). */
export function RecordsTable({ view, ...rows }: RowsProps & { view: ListView }) {
  const { config } = rows;
  const { sort } = view.choice;
  const table = useRef<HTMLTableElement>(null);
  useFocusInList(table);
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
          row={(record) => <RecordRow key={record.id} {...rows} pointedId={view.pointedId} record={record} />}
        />
      </table>
    </div>
  );
}
