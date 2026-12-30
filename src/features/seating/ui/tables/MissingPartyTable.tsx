import { t } from "@/shared/i18n";

import type { SeatingData } from "../../hooks/useSeating";

/** The couple and godparents only sit at their own table: once it is deleted, this brings it back. */
export function MissingPartyTable({ seating: { tables, parties, busy, addPartyTable } }: { seating: SeatingData }) {
  const isMissing = tables && !tables.some(({ table_type }) => table_type === "wedding_party");
  if (!isMissing || !parties.some(({ locked }) => locked)) return null;
  return (
    <div className="missing-table" role="note">
      <p>{t("The wedding party table is missing, so the couple and godparents have no seat.")}</p>
      <button className="button button-secondary" type="button" disabled={busy} onClick={addPartyTable}>
        {t("Add it back")}
      </button>
    </div>
  );
}
