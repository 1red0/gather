import { t } from "@/shared/i18n";
import { NavIcon } from "@/shared/ui/Icons";

import type { SeatingData } from "../../hooks/useSeating";
import { partyNames, tableTitleById, type Party } from "../../model/seating";

/** Guests who have a table, found by name: each leads to their table on the plan. */
export function SeatedMatches({
  parties,
  tables,
  onShowTable,
}: {
  parties: Party[];
  tables: SeatingData["tables"];
  onShowTable: (id: number) => void;
}) {
  if (!parties.length) return null;
  return (
    <section className="seated-matches" aria-label={t("Seated")}>
      <h3>{t("Seated")}</h3>
      <ul>
        {parties.map((party) => (
          <li key={party.key}>
            <button type="button" title={t("Show on the plan")} onClick={() => onShowTable(Number(party.tableId))}>
              <span className="party-name">{partyNames(party)}</span>
              <span className="seated-at">
                <NavIcon name="plan" />
                {tableTitleById(tables ?? [], party.tableId)}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
