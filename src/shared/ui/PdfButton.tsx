"use client";

import { useState } from "react";

import { api } from "@/shared/client/api";
import { isNoConnection, noConnection } from "@/shared/client/connection";
import { errorText } from "@/shared/client/error-text";
import { t } from "@/shared/i18n";

import { nothingToDownload } from "./DownloadCsvButton";
import { eventLine, type EventDetails } from "@/shared/client/event-details";
import { NavIcon } from "./Icons";
import { useToast } from "./Toast";

/** The line as this page last read it. */
let lastLine: string | null | undefined;

/** The wedding's date and place for the top of a PDF. Without internet it is the line of the PDF before, or there is no PDF. */
export async function pdfEventLine(): Promise<string | null> {
  try {
    lastLine = eventLine(await api<EventDetails>("/api/v1/event"));
  } catch (error) {
    if (lastLine === undefined) throw error;
  }
  return lastLine;
}

/** Makes a PDF in the browser and downloads it. Off until there is something to put in it, and until `ready`. */
export function PdfButton({
  hasData,
  ready = true,
  make,
}: {
  hasData: boolean | null;
  ready?: boolean;
  make: () => Promise<void>;
}) {
  const showToast = useToast();
  const [busy, setBusy] = useState(false);

  async function exportPdf() {
    setBusy(true);
    try {
      await make();
    } catch (failure) {
      // Part of the app's own code can be missing without internet too, which only the browser can tell.
      const error = navigator.onLine ? failure : noConnection(failure);
      const sorry = t("Could not create the PDF. Please try again.");
      // To the browser's log and Grafana, unless it is only the internet.
      if (!isNoConnection(error)) window.reportError(error);
      showToast(isNoConnection(error) ? errorText(error, sorry) : sorry, true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      className="button button-secondary"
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
