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

/** Picking starts from none. */
const canChoose = ({ counts, choices }: Arranging, scope: Scope): boolean =>
  scope === "picked" ? choices.length > 0 : counts[scope] > 0;

/** Which tables are arranged, in the little room a phone has. */
export function ScopeMenu({ arranging }: { arranging: Arranging }) {
  const { scope, setScope, counts } = arranging;
  return (
    <>
      <select
        aria-label={t("What do you arrange?")}
        value={scope}
        onChange={({ target }) => {
          const wanted = SCOPES.find((one) => one === target.value);
          if (wanted) setScope(wanted);
        }}
      >
        {SCOPES.map((one) => (
          <option key={one} value={one} disabled={!canChoose(arranging, one)}>
            {scopeText(one, counts[one])}
          </option>
        ))}
      </select>
      {scope === "picked" && <PickTables {...arranging} />}
    </>
  );
}

/** Which tables are arranged. */
export function ScopePicker({ arranging }: { arranging: Arranging }) {
  const { scope, setScope, counts } = arranging;
  return (
    <fieldset className="arrange-scope">
      <legend>{t("What do you arrange?")}</legend>
      {SCOPES.map((one) => (
        <label key={one}>
          <input
            type="radio"
            name="arrange-scope"
            checked={scope === one}
            disabled={!canChoose(arranging, one)}
            onChange={() => setScope(one)}
          />
          {scopeText(one, counts[one])}
        </label>
      ))}
      {scope === "picked" && <PickTables {...arranging} />}
    </fieldset>
  );
}

/** Which tables stay, and what is taken into account. */
export const AboutLayouts = ({ arranging: { fixed } }: { arranging: Arranging }) => (
  <div className="arrange-about">
    <h3>{t("They stay")}</h3>
    <p>
      {fixed.length ? t("Tables: {numbers}.", { numbers: numbersOf(fixed) }) : t("No table.")}{" "}
      {t("The lock in a table's panel keeps it in its place.")}
    </p>
    <h3>{t("Taken into account")}</h3>
    <p>
      {t(
        "The couple by the stage or at a wall, the parents beside them. Free space at the entrance and in front of the stage.",
      )}
    </p>
  </div>
);
