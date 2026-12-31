import { useState, type ReactNode } from "react";

import { AssigneeFilter } from "@/features/tasks/ui/AssigneeFilter";
import type { ApiRecord } from "@/shared/client/api";
import type { ShownGuest, Task } from "@/shared/domain/records";
import { t, tn } from "@/shared/i18n";
import { NavIcon } from "@/shared/ui/Icons";
import { Options } from "@/shared/ui/Options";
import { SearchBox } from "@/shared/ui/SearchBox";
import { PhoneSort } from "@/shared/ui/Sortable";

import type { ListView } from "../../hooks/useListView";
import type { ResourceConfig } from "../../model/resource-config";
import { FilterChips, FilterPanel } from "./ListFilters";

function CategorySelect({ config, view }: { config: ResourceConfig; view: ListView }) {
  if (!config.filterOptions) return null;
  return (
    <label className="filter-control">
      <span className="visually-hidden">{t("Filter list")}</span>
      <select value={view.choice.category} onChange={(event) => view.change({ category: event.target.value })}>
        <option value="">{config.phrases.allFilter}</option>
        <Options choices={config.filterOptions} />
      </select>
    </label>
  );
}

const FiltersButton = ({ active, open, onToggle }: { active: number; open: boolean; onToggle: () => void }) => (
  <button
    className={`button button-secondary filter-toggle${active ? " has-active" : ""}`}
    type="button"
    aria-expanded={open}
    aria-controls="list-filters"
    onClick={onToggle}
  >
    <NavIcon name="filter" />
    {t("Filters")}
    {active > 0 && <span className="filter-count">{active}</span>}
  </button>
);

/** Over a list: search, filter and, on a phone, sort it, and how much of it is left. */
export function ListToolbar({
  config,
  view,
  records,
  children,
}: {
  config: ResourceConfig;
  view: ListView;
  records: ApiRecord[];
  /** What else can be done to the list. */
  children?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const { choice, change, filters, activeFilters } = view;
  return (
    <>
      <div className="toolbar">
        <SearchBox
          label={t("Search this list")}
          placeholder={t("Search this list...")}
          value={choice.search}
          onChange={(search) => change({ search })}
        />
        <CategorySelect config={config} view={view} />
        {config.key === "tasks" && (
          <AssigneeFilter
            tasks={records as Task[]}
            value={choice.filters.assignee ?? ""}
            onChange={(whose) => view.setFilter("assignee", whose)}
          />
        )}
        <PhoneSort columns={config.columns} sort={choice.sort} onChange={(sort) => change({ sort })} />
        {filters.length > 0 && <FiltersButton active={activeFilters} open={open} onToggle={() => setOpen(!open)} />}
        {activeFilters > 0 && (
          <button className="link-button" type="button" onClick={() => change({ filters: {} })}>
            {t("Clear filters")}
          </button>
        )}
        {children}
        <span className="record-count" aria-live="polite">
          {config.key === "guests"
            ? tn(view.fitting, "{n} guest", "{n} guests")
            : tn(view.fitting, "{n} record", "{n} records")}
        </span>
      </div>
      {filters.length > 0 && open && <FilterPanel view={view} records={records as ShownGuest[]} />}
      {activeFilters > 0 && !open && <FilterChips view={view} records={records as ShownGuest[]} />}
    </>
  );
}
