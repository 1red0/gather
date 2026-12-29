"use client";

import type { Guest, SeatingTable } from "@/lib/domain/records";
import { useState } from "react";

import { api } from "@/lib/client/api";
import { hasSeatingPlan } from "@/lib/client/downloads";
import { todayIso } from "@/lib/client/format";
import type { RoomPlanData } from "@/lib/client/room-plan";
import { t } from "@/lib/i18n";

import { nothingToDownload } from "./DownloadCsvLink";
import { eventLine, type EventDetails } from "./EventInfo";
import { NavIcon } from "./Icons";
import { useToast } from "./Toast";

/** Downloads the seating plan, as the page shows it, as a PDF. */
export function ExportSeatingPdfButton({ tables, guests }: { tables: SeatingTable[] | null; guests: Guest[] }) {
  const showToast = useToast();
  const [busy, setBusy] = useState(false);
  const hasData = tables && hasSeatingPlan(tables, guests);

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
      await downloadSeatingPdf({ tables, guests, eventLine: eventLine(event), generatedOn: todayIso(), room });
    } catch (error) {
      console.error("PDF export failed:", error);
      showToast(t("Could not create the PDF. Please try again."), true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      className="button button-primary"
      type="button"
      disabled={!hasData || busy}
      title={nothingToDownload(hasData)}
      aria-busy={busy}
      onClick={exportPdf}
    >
      <NavIcon name="download" />
      {t("Export PDF")}
    </button>
  );
}
