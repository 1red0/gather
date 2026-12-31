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
import { finish, paragraph } from "@/shared/pdf/blocks";
import { downloadPdf } from "@/shared/pdf/files";
import { createPdf, type PdfAssets } from "@/shared/pdf/pdf";
import { type AboutWedding, titleBlock, titleWithWedding } from "@/shared/pdf/wedding";

import { buildGuestList } from "../model/guest-list";
import { drawNames } from "./name-columns";

export interface GuestListPdfInput extends AboutWedding {
  /** Every guest, with their table's number as `table_number`. */
  guests: Guest[];
}

/** "120 people · 8 guests have not replied yet"; nothing for an empty list. */
function countLine(listed: Guest[]): string[] {
  if (!listed.length) return [];
  const awaiting = listed.filter((guest) => statusOf(guest) === "pending").length;
  const parts = [
    describePeople(countPeople(listed)),
    awaiting ? tn(awaiting, "{n} guest has not replied yet", "{n} guests have not replied yet") + " (*)" : null,
  ];
  return [parts.filter(Boolean).join(" · ")];
}

/** The PDF file's bytes. */
export async function buildGuestListPdf(input: GuestListPdfInput, assets: PdfAssets): Promise<Uint8Array> {
  const title = t("Guest list");
  const pdf = await createPdf(titleWithWedding(title, input), assets);
  const { listed, weddingParty, others } = buildGuestList(input.guests);

  titleBlock(pdf, title, input, countLine(listed));
  if (!listed.length) paragraph(pdf, t("No guests yet"));
  if (weddingParty.length) {
    drawNames(pdf, t("The couple and the godparents"), weddingParty);
    pdf.y -= 22;
  }
  if (others.length) drawNames(pdf, t("Guests A to Z"), others);
  return finish(pdf, titleWithWedding(title, input));
}

/** Builds the PDF and saves it through the browser's download. */
export const downloadGuestListPdf = (input: GuestListPdfInput): Promise<void> =>
  downloadPdf(t("guest-list"), input, buildGuestListPdf);
