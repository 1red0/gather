import { t } from "@/shared/i18n";
import { NavIcon } from "@/shared/ui/Icons";
import { RadioGroup } from "@/shared/ui/RadioGroup";

import type { LastView, TablesView } from "../hooks/last-view";
import type { LoadedSeating } from "../hooks/useSeating";
import { isWaiting, seatsNeeded } from "../model/seating";

/** On a computer: the tables as a list, or on the plan. */
export const ViewSwitch = ({ view, onChoose }: { view: TablesView; onChoose: (view: TablesView) => void }) => (
  <RadioGroup
    className="view-switch no-print"
    aria-label={t("Show tables as")}
    chosen={view}
    onPick={onChoose}
    options={(["list", "plan"] as const).map((value) => ({
      value,
      content: (
        <>
          <NavIcon name={value} />
          {value === "list" ? t("Table list") : t("Room plan")}
        </>
      ),
    }))}
  />
);

/** A phone shows one at a time: who has no table, the tables, or the plan. */
export function PhoneTabs({
  seating,
  shows: { tab, view },
  onPick,
}: {
  seating: LoadedSeating;
  shows: Pick<LastView, "tab" | "view">;
  onPick: (change: Partial<LastView>) => void;
}) {
  const tabs = [
    {
      name: t("Not seated"),
      count: seatsNeeded(seating.parties.filter(isWaiting)),
      isOpen: tab === "guests",
      to: { tab: "guests" },
    },
    {
      name: t("Tables"),
      count: seating.tables.length,
      isOpen: tab === "tables" && view === "list",
      to: { tab: "tables", view: "list" },
    },
    { name: t("Floor plan"), isOpen: tab === "tables" && view === "plan", to: { tab: "tables", view: "plan" } },
  ] as const;
  return (
    <div className="seating-tabs no-print" role="tablist" aria-label={t("Show")}>
      {tabs.map(({ name, isOpen, to, ...rest }) => (
        <button key={name} type="button" role="tab" aria-selected={isOpen} onClick={() => onPick(to)}>
          {name} {"count" in rest && <span>{rest.count}</span>}
        </button>
      ))}
    </div>
  );
}
