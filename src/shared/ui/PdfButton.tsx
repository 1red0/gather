"use client";

import { useState } from "react";

import { api } from "@/shared/client/api";
import { t } from "@/shared/i18n";

import { nothingToDownload } from "./DownloadCsvButton";
import { eventLine, type EventDetails } from "@/shared/client/event-details";
import { NavIcon } from "./Icons";
import { useToast } from "./Toast";

/** The wedding's names, date and place for the top of a PDF; the export works without them. */
export const pdfEventLine = async () => eventLine(await api<EventDetails>("/api/v1/event").catch(() => null));

/** Makes a PDF in the browser and downloads it. Off until there is something to put in it, and until `ready`. */
export function PdfButton({
  hasData,
  ready = true,
  primary = true,
  make,
}: {
  hasData: boolean | null;
  ready?: boolean;
  primary?: boolean;
  make: () => Promise<void>;
}) {
  const showToast = useToast();
  const [busy, setBusy] = useState(false);

  async function exportPdf() {
    setBusy(true);
    try {
      await make();
    } catch (error) {
      // Never the network's or the server's doing alone: to the browser's log and Grafana.
      window.reportError(error);
      showToast(t("Could not create the PDF. Please try again."), true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      className={`button ${primary ? "button-primary" : "button-secondary"}`}
      type="button"
      disabled={!hasData || !ready || busy}
      title={nothingToDownload(hasData)}
      aria-busy={busy}
      onClick={exportPdf}
    >
      <NavIcon name="download" />
      {t("Export PDF")}
    </button>
  );
}
