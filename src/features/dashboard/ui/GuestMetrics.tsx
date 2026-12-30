"use client";

import { describePeople, seatsFor } from "@/features/seating/model/seating";
import type { SeatingTable } from "@/shared/domain/records";
import { t, tn } from "@/shared/i18n";
import { MetricCard } from "@/shared/ui/MetricCard";

import type { GuestTotals } from "../model/guest-totals";

/** The four big numbers at the top of the dashboard. */
export function GuestMetrics({ totals, tables }: { totals: GuestTotals; tables: SeatingTable[] }) {
  const { everyone, coming, notReplied, seated, needsTable } = totals;
  return (
    <div className="metric-grid">
      <MetricCard art={0} icon="guests" label={t("Guests")} value={everyone.total} detail={describePeople(everyone)} />
      <MetricCard
        art={1}
        icon="check"
        label={t("RSVP yes")}
        value={coming.total}
        detail={`${describePeople(coming)} · ${t("{n} awaiting a reply", { n: notReplied.total })}`}
        accent="metric-green"
      />
      <MetricCard
        art={2}
        icon="furniture"
        label={t("Seat capacity")}
        value={tables.reduce((sum, table) => sum + (table.capacity || 0), 0)}
        detail={tn(seatsFor(seated), "{n} seat assigned at tables", "{n} seats assigned at tables")}
        accent="metric-gold"
      />
      <MetricCard
        art={3}
        icon="seating"
        label={t("Needs a table")}
        value={needsTable.total}
        detail={needsTable.children ? describePeople(needsTable) : t("Confirmed guests without a valid table")}
        accent={needsTable.total ? "metric-coral" : "metric-green"}
      />
    </div>
  );
}
