import { t } from "@/shared/i18n";

import type { Arranging } from "../../../hooks/useArranging";
import { SCOPES, type Scope } from "../../../model/arranging/layouts";
import type { PlanTable } from "../../../model/room/types";
import { tableNumber } from "../../../model/seating";

const scopeText = (scope: Scope, n: number): string =>
  ({
    loose: t("Only the tables not placed yet ({n})", { n }),
    picked: t("The tables I pick"),
    unlocked: t("All of them, except the locked ones ({n})", { n }),
  })[scope];

const numbersOf = (tables: PlanTable[]): string =>
  tables
    .map(tableNumber)
    .toSorted((a, b) => a - b)
    .join(", ");

/** The tables to pick from, by their numbers. */
const PickTables = ({ choices, picked, pick }: Arranging) => (
  <div className="arrange-tables" role="group" aria-label={t("The tables I pick")}>
    {choices.map((table) => (
      <label key={table.id}>
        <input
          type="checkbox"
          aria-label={t("Table {id}", { id: tableNumber(table) })}
          checked={picked.has(table.id)}
          onChange={({ target }) => pick(table.id, target.checked)}
        />
        <span>{tableNumber(table)}</span>
      </label>
    ))}
  </div>
);

/** Which tables are arranged, which stay, and what is taken into account. */
export function ScopePicker({ arranging }: { arranging: Arranging }) {
  const { scope, setScope, counts, fixed, choices } = arranging;
  // Picking starts from none.
  const canChoose = (one: Scope) => (one === "picked" ? choices.length > 0 : counts[one] > 0);
  return (
    <div className="arrange-scope">
      <fieldset>
        <legend>{t("What do you arrange?")}</legend>
        {SCOPES.map((one) => (
          <label key={one}>
            <input
              type="radio"
              name="arrange-scope"
              checked={scope === one}
              disabled={!canChoose(one)}
              onChange={() => setScope(one)}
            />
            {scopeText(one, counts[one])}
          </label>
        ))}
        {scope === "picked" && <PickTables {...arranging} />}
      </fieldset>
      <div className="arrange-about">
        <h3>{t("They stay")}</h3>
        <p>
          {fixed.length ? t("Tables: {numbers}.", { numbers: numbersOf(fixed) }) : t("No table.")}{" "}
          {t("The lock in a table's panel keeps it in its place.")}
        </p>
      </div>
      <div className="arrange-about">
        <h3>{t("Taken into account")}</h3>
        <p>
          {t(
            "The couple by the stage or at a wall, the parents beside them. Free space at the entrance and in front of the stage.",
          )}
        </p>
      </div>
    </div>
  );
}
