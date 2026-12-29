"use client";

import { api } from "@/lib/client/api";
import { hasSeatingPlan } from "@/lib/client/downloads";
import { todayIso } from "@/lib/client/format";
import type { RoomPlanData } from "@/lib/client/room-plan";
import type { Guest, SeatingTable } from "@/lib/domain/records";

import { PdfButton, pdfEventLine } from "./PdfButton";

/** Downloads the seating plan, as the page shows it, as a PDF. */
export function ExportSeatingPdfButton({ tables, guests }: { tables: SeatingTable[] | null; guests: Guest[] }) {
  async function make() {
    if (!tables) return;
    // Loaded on demand: the PDF library is only needed for this button.
    const [{ downloadSeatingPdf }, line, room] = await Promise.all([
      import("@/features/seating/pdf/seating-pdf"),
      pdfEventLine(),
      // The room plan page; left out if it can't be loaded.
      api<RoomPlanData>("/api/v1/room").catch(() => null),
    ]);
    await downloadSeatingPdf({ tables, guests, eventLine: line, generatedOn: todayIso(), room });
  }
  return <PdfButton hasData={tables && hasSeatingPlan(tables, guests)} make={make} />;
}
