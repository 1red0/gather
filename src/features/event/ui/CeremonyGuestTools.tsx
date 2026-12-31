import { choices } from "@/features/records/model/choices";
import { t } from "@/shared/i18n";
import { Options } from "@/shared/ui/Options";

/** Which guests of the checklist are shown. */
export interface Shown {
  search: string;
  /** "guest_side:bride", or "" for all (see isInGroup). */
  group: string;
  onlyTicked: boolean;
}

const groupChoices = () =>
  (["guest_side", "guest_type"] as const).flatMap((field) =>
    choices(field)
      .filter(([value]) => ["family", "friend", "bride", "groom", "both"].includes(value))
      .filter(([value]) => field === "guest_side" || value === "family" || value === "friend")
      .map(([value, label]) => [`${field}:${value}`, label] as const),
  );

/** Finds guests in the checklist, and ticks everyone it shows. */
export function CeremonyGuestTools({
  shown,
  onChange,
  count,
  allTicked,
  onTickAll,
}: {
  shown: Shown;
  onChange: (shown: Shown) => void;
  /** Guests shown who can be ticked. */
  count: number;
  allTicked: boolean;
  /** Left out for whoever may only look. */
  onTickAll?: ((ticked: boolean) => void) | undefined;
}) {
  return (
    <div className="ceremony-guests-tools">
      <label className="search-box">
        <span className="search-icon" aria-hidden="true" />
        <span className="visually-hidden">{t("Find a guest")}</span>
        <input
          type="search"
          placeholder={t("Type a name…")}
          value={shown.search}
          onChange={(event) => onChange({ ...shown, search: event.target.value })}
        />
      </label>
      <label className="filter-control">
        <span className="visually-hidden">{t("Show")}</span>
        <select value={shown.group} onChange={(event) => onChange({ ...shown, group: event.target.value })}>
          <option value="">{t("All guests")}</option>
          <Options choices={groupChoices()} />
        </select>
      </label>
      <label className="checkbox-inline">
        <input
          type="checkbox"
          checked={shown.onlyTicked}
          onChange={(event) => onChange({ ...shown, onlyTicked: event.target.checked })}
        />
        <span>{t("Only ticked")}</span>
      </label>
      {onTickAll && count > 0 && (
        <button className="button button-secondary" type="button" onClick={() => onTickAll(!allTicked)}>
          {allTicked ? t("Untick all {n}", { n: count }) : t("Tick all {n}", { n: count })}
        </button>
      )}
    </div>
  );
}
