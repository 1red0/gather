import type { HistoryAbout } from "@/shared/domain/history";
import { useLoaded } from "@/shared/hooks/useLoaded";
import { t } from "@/shared/i18n";
import { SearchBox } from "@/shared/ui/SearchBox";

import type { HistoryFilterState } from "../hooks/useHistoryFilter";
import { actorName } from "../model/changes";

const abouts = (): Array<[HistoryAbout, string]> => [
  ["guests", t("Guests")],
  ["answers", t("Guests' answers")],
  ["tables", t("Tables and the room")],
  ["money", t("Vendors and money")],
  ["tasks", t("To-do")],
  ["event", t("The event")],
];

interface ChoiceProps<T extends string> {
  label: string;
  all: string;
  value: T | "";
  options: Array<[T, string]>;
  onPick: (value: T | "") => void;
}

function Choice<T extends string>({ label, all, value, options, onPick }: ChoiceProps<T>) {
  const pick = (picked: string) => onPick(options.find(([option]) => option === picked)?.[0] ?? "");
  return (
    <label className="filter-control">
      <span className="visually-hidden">{label}</span>
      <select value={value} onChange={(event) => pick(event.target.value)}>
        <option value="">{all}</option>
        {options.map(([option, name]) => (
          <option key={option} value={option}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Search by name, who made the change and what it was about; and the one guest whose history was asked for. */
export function HistoryTools({ filter, guestName }: { filter: HistoryFilterState; guestName: string | undefined }) {
  const { narrowing, change } = filter;
  // Without it there is one choice less; the changes themselves say when the server doesn't answer.
  const { data: actors } = useLoaded<string[]>("/api/v1/history/people");
  return (
    <>
      <div className="toolbar history-tools">
        <SearchBox
          label={t("Search by name")}
          placeholder={t("Search by name...")}
          value={narrowing.q}
          onChange={(q) => change({ q })}
        />
        <Choice
          label={t("Who made the change")}
          all={t("Changed by anyone")}
          value={narrowing.actor}
          options={(actors ?? []).map((actor) => [actor, actorName(actor)])}
          onPick={(actor) => change({ actor })}
        />
        <Choice
          label={t("What was changed")}
          all={t("About anything")}
          value={narrowing.about}
          options={abouts()}
          onPick={(about) => change({ about })}
        />
      </div>
      {narrowing.guest && (
        <ul className="filter-chips" aria-label={t("Active filters")}>
          <li>
            <button
              className="filter-chip"
              type="button"
              aria-label={t("Remove filter {filter}", { filter: guestName ?? t("one guest") })}
              onClick={() => change({ guest: "" })}
            >
              <span>
                {t("Only about")} <strong>{guestName ?? t("one guest")}</strong>
              </span>
              <span aria-hidden="true">×</span>
            </button>
          </li>
        </ul>
      )}
    </>
  );
}
