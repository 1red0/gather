"use client";

import { hasGuestsToList } from "@/lib/client/downloads";
import { todayIso } from "@/lib/client/format";
import type { Guest } from "@/lib/domain/records";

import { PdfButton, pdfEventLine } from "./PdfButton";

/** Downloads the whole guest list from A to Z, whatever the page is filtered or sorted by, as a PDF. */
export function ExportGuestListPdfButton({ guests }: { guests: Guest[] | null }) {
  async function make() {
    if (!guests) return;
    // Loaded on demand: the PDF library is only needed for this button.
    const [{ downloadGuestListPdf }, line] = await Promise.all([
      import("@/features/guests/pdf/guest-list-pdf"),
      pdfEventLine(),
    ]);
    await downloadGuestListPdf({ guests, eventLine: line, generatedOn: todayIso() });
  }
  return <PdfButton primary={false} hasData={guests && hasGuestsToList(guests)} make={make} />;
}
