"use client";

import { useState } from "react";

import { api } from "@/shared/client/api";
import { isNoConnection, noConnection } from "@/shared/client/connection";
import { errorText } from "@/shared/client/error-text";
import { eventLine, type EventDetails } from "@/shared/client/event-details";
import { todayIso } from "@/shared/client/format";
import { t } from "@/shared/i18n";
import type { AboutWedding } from "@/shared/pdf/wedding";

import { nothingToDownload } from "./DownloadCsvButton";
import { NavIcon } from "./Icons";
import { usePlanner } from "./PlannerContext";
import { useToast } from "./Toast";

/** When and where the wedding is, as this page last read it. */
let lastEvent: Pick<AboutWedding, "eventLine" | "eventDate"> | undefined;

/** The wedding's date and place for the top of a PDF. Without internet they are those of the PDF before, or there is no PDF. */
async function readEvent() {
  try {
    const event = await api<EventDetails>("/api/v1/event");
    lastEvent = { eventLine: eventLine(event), eventDate: event.event_date };
  } catch (error) {
    if (!lastEvent) throw error;
  }
  return lastEvent;
}

export type MakePdf = (about: AboutWedding) => Promise<void>;

/** Makes a PDF in the browser and downloads it, and says so when it can't. */
export function useMakingPdf() {
  const showToast = useToast();
  const { wedding } = usePlanner();
  const [busy, setBusy] = useState(false);

  async function run(make: MakePdf) {
    setBusy(true);
    try {
      await make({ ...(await readEvent()), weddingName: wedding?.name ?? null, generatedOn: todayIso() });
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
  return { busy, run };
}

/** Off until there is something to put in the PDF, and until `ready`. */
export function PdfButton({
  hasData,
  ready = true,
  busy,
  onClick,
}: {
  hasData: boolean | null;
  ready?: boolean;
  busy: boolean;
  onClick: () => void;
}) {
  return (
    <button
      className="button button-secondary"
      type="button"
      disabled={!hasData || !ready || busy}
      title={nothingToDownload(hasData)}
      aria-busy={busy}
      onClick={onClick}
    >
      <NavIcon name="download" />
      {t("Export PDF")}
    </button>
  );
}

/** Makes a PDF in the browser and downloads it. */
export function MakePdfButton({ make, ...button }: { hasData: boolean | null; ready?: boolean; make: MakePdf }) {
  const { busy, run } = useMakingPdf();
  return <PdfButton {...button} busy={busy} onClick={() => void run(make)} />;
}
