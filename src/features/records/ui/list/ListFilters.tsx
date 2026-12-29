import type { ShownGuest } from "@/shared/domain/records";
import { t } from "@/shared/i18n";

import type { ListView } from "../../hooks/useListView";
import type { ListFilter } from "../../model/filters";

interface FiltersProps {
  view: ListView;
  /** All of the list, which some filters take their options from. */
  records: ShownGuest[];
}

function FilterField({
  filter,
  value,
  records,
  onPick,
}: {
  filter: ListFilter;
  value: string;
  records: ShownGuest[];
  onPick: (value: string) => void;
}) {
  const options = filter.options(records);
  return (
    <label className={`filter-field${value ? " is-active" : ""}`}>
      <span>{filter.label}</span>
      <select value={value} onChange={(event) => onPick(event.target.value)}>
        <option value="">{filter.allLabel}</option>
        {options.map(([option, label]) => (
          <option key={option} value={option}>
            {label}
          </option>
        ))}
        {/* Keep a chosen value visible even if no record has it any more (e.g. a table emptied). */}
        {value && !options.some(([option]) => option === value) && <option value={value}>{value}</option>}
      </select>
    </label>
  );
}

/** Every filter of the list, to choose from. */
export const FilterPanel = ({ view: { filters, choice, setFilter }, records }: FiltersProps) => (
  <div className="filter-panel" id="list-filters" role="group" aria-label={t("Filters")}>
    {filters.map((filter) => (
      <FilterField
        key={filter.key}
        filter={filter}
        value={choice.filters[filter.key] ?? ""}
        records={records}
        onPick={(value) => setFilter(filter.key, value)}
      />
    ))}
  </div>
);

/** The filters in use while the panel is closed, each to take off with a tap. */
export const FilterChips = ({ view: { filters, choice, setFilter }, records }: FiltersProps) => (
  <ul className="filter-chips" aria-label={t("Active filters")}>
    {filters.flatMap(({ key, label: name, options }) => {
      const value = choice.filters[key];
      if (!value) return [];
      const label = options(records).find(([option]) => option === value)?.[1] ?? value;
      return (
        <li key={key}>
          <button
            className="filter-chip"
            type="button"
            aria-label={t("Remove filter {filter}", { filter: `${name}: ${label}` })}
            onClick={() => setFilter(key, "")}
          >
            <span>
              {name}: <strong>{label}</strong>
            </span>
            <span aria-hidden="true">×</span>
          </button>
        </li>
      );
    })}
  </ul>
);
