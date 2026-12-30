/**
 * The guest list as a PDF: one A–Z list of names with their table, with the
 * groom, the bride and the godparents in a small part of their own at its
 * top. Guests who declined are left out. Built in the browser from the guests
 * the Guests page shows.
 */
import { statusOf } from "../model/children-report";
import { countPeople, describePeople } from "@/features/seating/model/seating";
import type { Guest } from "@/shared/domain/records";
import { t, tn } from "@/shared/i18n";
import { eventTitleLine, finish, paragraph, titleBlock, type TitleLine } from "@/shared/pdf/blocks";
import { downloadPdfFile, loadPdfAssets } from "@/shared/pdf/files";
import { createPdf, type PdfAssets } from "@/shared/pdf/pdf";

import { buildGuestList } from "../model/guest-list";
import { drawNames } from "./name-columns";

export interface GuestListPdfInput {
  /** Every guest, with their table's number as `table_number`. */
  guests: Guest[];
  /** "Saturday, 12 September 2027 at 17:00 · Restaurant", when known. */
  eventLine?: string | null;
  /** YYYY-MM-DD. */
  generatedOn: string;
}

/** "120 people · 8 guests have not replied yet"; nothing for an empty list. */
function countLine(listed: Guest[]): TitleLine[] {
  if (!listed.length) return [];
  const awaiting = listed.filter((guest) => statusOf(guest) === "pending").length;
  const parts = [
    describePeople(countPeople(listed)),
    awaiting ? tn(awaiting, "{n} guest has not replied yet", "{n} guests have not replied yet") : null,
  ];
  return [{ text: parts.filter(Boolean).join(" · ") }];
}

/** The PDF file's bytes. */
export async function buildGuestListPdf(input: GuestListPdfInput, assets: PdfAssets): Promise<Uint8Array> {
  const title = t("Guest list");
  const pdf = await createPdf(title, assets);
  const { listed, weddingParty, others } = buildGuestList(input.guests);

  titleBlock(pdf, title, input.generatedOn, [...eventTitleLine(input.eventLine), ...countLine(listed)]);
  if (!listed.length) paragraph(pdf, t("No guests yet"));
  if (weddingParty.length) {
    drawNames(pdf, t("The couple and the godparents"), weddingParty);
    pdf.y -= 22;
  }
  if (others.length) drawNames(pdf, t("Guests A to Z"), others);
  return finish(pdf, title);
}

/** Builds the PDF and saves it through the browser's download. */
export async function downloadGuestListPdf(input: GuestListPdfInput): Promise<void> {
  const bytes = await buildGuestListPdf(input, await loadPdfAssets(input));
  await downloadPdfFile(bytes, t("guest-list-{date}.pdf", { date: input.generatedOn }));
}
