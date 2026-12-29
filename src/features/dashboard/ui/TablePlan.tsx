"use client";

import { seatsTaken, tableTitle } from "@/features/seating/model/seating";
import { TableFill } from "@/shared/appearance/Look";
import type { Guest, SeatingTable } from "@/shared/domain/records";
import { t, tn } from "@/shared/i18n";
import { PanelHeading } from "@/shared/ui/Panel";
import { PlannerLink } from "@/shared/ui/PlannerLink";

function TableSeats({ table, seated }: { table: SeatingTable; seated: number }) {
  const capacity = table.capacity || 0;
  return (
    <div className="seat-row">
      <div className="seat-label">
        <strong>{tableTitle(table)}</strong>
        <span>
          {t("{available} available · {seated} / {capacity} assigned", {
            available: table.available_seats,
            seated,
            capacity,
          })}
        </span>
      </div>
      <TableFill capacity={capacity} taken={seated} />
    </div>
  );
}

/** How full each table is, and how many confirmed guests still need one. */
export function TablePlan({
  tables,
  guests,
  needsTable,
}: {
  tables: SeatingTable[];
  guests: Guest[];
  needsTable: number;
}) {
  return (
    <section className="insight-panel">
      <PanelHeading
        eyebrow={t("SEATING")}
        icon="plan"
        title={t("Table plan")}
        aside={<PlannerLink href="/seating">{t("Tables & seating")}</PlannerLink>}
      />
      {tables.length ? (
        <div className="seat-list">
          {tables.map((table) => (
            <TableSeats key={table.id} table={table} seated={seatsTaken(guests, table.id)} />
          ))}
        </div>
      ) : (
        <p className="panel-empty">{t("No tables added yet.")}</p>
      )}
      {needsTable > 0 && (
        <p className="inline-notice">
          {tn(
            needsTable,
            "{n} confirmed guest needs a table assignment.",
            "{n} confirmed guests need a table assignment.",
          )}
        </p>
      )}
    </section>
  );
}
