import type { ApiRecord } from "@/lib/client/api";
import { formatDate, todayIso } from "@/lib/client/format";
import { choiceLabel } from "@/lib/client/resources";
import { t, tn } from "@/lib/i18n";

import { longDate, type EventDetails } from "./EventInfo";

/** A guest together with their plus-one, holder first. */
interface PrintParty {
  members: ApiRecord[];
  tableId: number | null;
  declined: boolean;
}

/**
 * The seating plan as it should look on paper: one box per occupied table
 * with a numbered guest list, menu counts for the venue, and who still has
 * no table. Hidden on screen; shown instead of the interactive plan when
 * printing (see `.print-plan` in globals.css).
 */
export function SeatingPrint({ tables, parties, event }: { tables: ApiRecord[]; parties: PrintParty[]; event: EventDetails | null }) {
  const attending = (party: PrintParty) => party.members.filter((member) => member.rsvp_status !== "no");
  const seatedAt = (tableId: number) => parties.filter((party) => party.tableId === tableId).flatMap(attending);
  const occupied = tables.filter((table) => seatedAt(table.id).length > 0);
  const seated = occupied.flatMap((table) => seatedAt(table.id));
  const veg = seated.filter((guest) => guest.menu_type === "vegetarian").length;
  const unseated = parties.filter((party) => party.tableId == null && !party.declined).flatMap(attending);
  const pendingShown = seated.some((guest) => guest.rsvp_status === "pending");
  const place = [event?.location_name, event?.location_address].filter(Boolean).join(", ");
  const when = [event?.event_date ? longDate(event.event_date) : null, event?.event_time ? t("at {time}", { time: event.event_time }) : null]
    .filter(Boolean)
    .join(" ");

  return (
    <div className="print-plan" aria-hidden="true">
      <header className="print-header">
        <div>
          <h1>{t("Seating plan")}</h1>
          {(when || place) && <p>{[when, place].filter(Boolean).join(" · ")}</p>}
        </div>
        <p className="print-date">{t("Printed on {date}", { date: formatDate(todayIso()) })}</p>
      </header>

      <p className="print-summary">
        {tn(seated.length, "{n} guest seated", "{n} guests seated")} · {tn(occupied.length, "{n} table", "{n} tables")} ·{" "}
        {t("{standard} standard, {veg} vegetarian menus", { standard: seated.length - veg, veg })}
      </p>

      <div className="print-tables">
        {occupied.map((table) => {
          const guests = seatedAt(table.id);
          const tableVeg = guests.filter((guest) => guest.menu_type === "vegetarian").length;
          return (
            <section key={table.id} className="print-table">
              <h2>
                {t("Table {id}", { id: table.id })}
                {table.name ? ` · ${table.name}` : ""}
              </h2>
              <p className="print-table-type">
                {choiceLabel("table_type", table.table_type)} · {guests.length}/{table.capacity}
              </p>
              <ol>
                {guests.map((guest) => (
                  <li key={guest.id}>
                    {guest.name}
                    {guest.rsvp_status === "pending" && <span className="print-mark"> *</span>}
                    {guest.menu_type === "vegetarian" && <span className="print-veg"> {t("veg")}</span>}
                  </li>
                ))}
              </ol>
              <p className="print-table-menus">
                {t("{standard} standard, {veg} vegetarian menus", { standard: guests.length - tableVeg, veg: tableVeg })}
              </p>
            </section>
          );
        })}
      </div>

      {unseated.length > 0 && (
        <section className="print-unseated">
          <h2>{t("Without a table")} ({unseated.length})</h2>
          <p>{unseated.map((guest) => guest.name).join(", ")}</p>
        </section>
      )}
      {pendingShown && <p className="print-legend">* {t("has not replied yet")}</p>}
    </div>
  );
}
