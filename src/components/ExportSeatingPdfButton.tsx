"use client";

import { useState } from "react";

import { api, type ApiRecord } from "@/lib/client/api";
import { todayIso } from "@/lib/client/format";
import type { RoomPlanData } from "@/lib/client/room-plan";
import { t } from "@/lib/i18n";

import { longDate, type EventDetails } from "./EventInfo";
import { NavIcon } from "./Icons";
import { useToast } from "./Toast";

/** Downloads the seating plan, as the page shows it, as a PDF. */
export function ExportSeatingPdfButton({ tables, guests }: { tables: ApiRecord[] | null; guests: ApiRecord[] }) {
  const showToast = useToast();
  const [busy, setBusy] = useState(false);

  const exportPdf = async () => {
    if (!tables) return;
    setBusy(true);
    try {
      // Loaded on demand: the PDF library is only needed for this button.
      const [{ downloadSeatingPdf }, event, room] = await Promise.all([
        import("@/lib/client/seating-pdf"),
        // Only for the header; the export works without it.
        api<EventDetails>("/api/v1/event").catch(() => null),
        // The room plan page; left out if it can't be loaded.
        api<RoomPlanData>("/api/v1/room").catch(() => null),
      ]);
      const place = [event?.location_name, event?.location_address].filter(Boolean).join(", ");
      const when = [event?.event_date ? longDate(event.event_date) : null, event?.event_time ? t("at {time}", { time: event.event_time }) : null]
        .filter(Boolean)
        .join(" ");
      await downloadSeatingPdf({ tables, guests, eventLine: [when, place].filter(Boolean).join(" · ") || null, generatedOn: todayIso(), room });
    } catch (error) {
      console.error("PDF export failed:", error);
      showToast(t("Could not create the PDF. Please try again."), true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <button className="button button-primary" type="button" disabled={!tables || busy} aria-busy={busy} onClick={exportPdf}>
      <NavIcon name="download" />
      {busy ? t("Creating PDF...") : t("Export PDF")}
    </button>
  );
}
