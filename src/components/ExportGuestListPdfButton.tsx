"use client";

import type { Guest } from "@/lib/domain/records";
import { useState } from "react";

import { api } from "@/lib/client/api";
import { hasGuestsToList } from "@/lib/client/downloads";
import { todayIso } from "@/lib/client/format";
import { t } from "@/lib/i18n";

import { nothingToDownload } from "./DownloadCsvLink";
import { eventLine, type EventDetails } from "./EventInfo";
import { NavIcon } from "./Icons";
import { useToast } from "./Toast";

/** Downloads the whole guest list from A to Z, whatever the page is filtered or sorted by, as a PDF. */
export function ExportGuestListPdfButton({ guests }: { guests: Guest[] | null }) {
  const showToast = useToast();
  const [busy, setBusy] = useState(false);
  const hasData = guests && hasGuestsToList(guests);

  const exportPdf = async () => {
    if (!guests) return;
    setBusy(true);
    try {
      // Loaded on demand: the PDF library is only needed for this button.
      const [{ downloadGuestListPdf }, event] = await Promise.all([
        import("@/lib/client/guest-list-pdf"),
        // Only for the header; the export works without it.
        api<EventDetails>("/api/v1/event").catch(() => null),
      ]);
      await downloadGuestListPdf({ guests, eventLine: eventLine(event), generatedOn: todayIso() });
    } catch (error) {
      console.error("PDF export failed:", error);
      showToast(t("Could not create the PDF. Please try again."), true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      className="button button-secondary"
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
