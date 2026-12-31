"use client";

import { api } from "@/shared/client/api";
import { hasSeatingPlan } from "@/features/records/model/downloads";
import type { RoomPlanData } from "../model/room/types";
import type { Guest, SeatingTable } from "@/shared/domain/records";

import { MakePdfButton, type MakePdf } from "@/shared/ui/PdfButton";

/** Downloads the seating plan, as the page shows it, as a PDF. */
export function ExportSeatingPdfButton({ tables, guests }: { tables: SeatingTable[] | null; guests: Guest[] }) {
  const make: MakePdf = async (about) => {
    if (!tables) return;
    // Loaded on demand: the PDF library is only needed for this button.
    const [{ downloadSeatingPdf }, room] = await Promise.all([
      import("../pdf/seating-pdf"),
      // The room plan page; left out if it can't be loaded.
      api<RoomPlanData>("/api/v1/room").catch(() => null),
    ]);
    await downloadSeatingPdf({ ...about, tables, guests, room });
  };
  return <MakePdfButton hasData={tables && hasSeatingPlan(tables, guests)} make={make} />;
}
