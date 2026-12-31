/**
 * The guests with what each answered and their phone, a row each, for going
 * through the list with a pen or calling those who haven't answered: everyone,
 * or whom the Guests page shows. Unlike the list by tables, those who declined
 * are on it too.
 */
import { choiceLabel } from "@/features/records/model/choices";
import type { ShownGuest } from "@/shared/domain/records";
import { t, tn } from "@/shared/i18n";
import { finish } from "@/shared/pdf/blocks";
import { downloadPdf } from "@/shared/pdf/files";
import { createPdf, type PdfAssets } from "@/shared/pdf/pdf";
import { drawTable, type Table } from "@/shared/pdf/table";
import { type AboutWedding, titleBlock, titleWithWedding } from "@/shared/pdf/wedding";
import { clean } from "@/shared/pdf/words";

import { byName, noteOf, tableNumbers } from "../model/guest-list";

export interface GuestAnswersPdfInput extends AboutWedding {
  /** Every guest: a plus-one's table is their guest's. */
  guests: ShownGuest[];
  /** Whom the page shows, in its order; null for everyone, by name. */
  shown: ShownGuest[] | null;
}

function answersTable({ guests, shown }: GuestAnswersPdfInput): Table {
  const tables = tableNumbers(guests);
  const listed = shown ?? byName(guests);
  return {
    eyebrow: t("WHO IS COMING"),
    title: tn(listed.length, "{n} guest", "{n} guests"),
    columns: [
      { header: t("Guest"), width: 0.42 },
      { header: t("RSVP"), width: 0.2 },
      { header: t("Phone"), width: 0.24 },
      { header: t("Table"), width: 0.14 },
    ],
    rows: listed.map((guest) => {
      const table = tables.get(guest.id);
      return {
        cells: [
          [clean(guest.name), noteOf(guest)].filter(Boolean).join(" · "),
          choiceLabel("rsvp_status", guest.rsvp_status),
          clean(guest.phone),
          table ? String(table) : "",
        ],
        // Those still to be asked stand out.
        bold: guest.rsvp_status === "pending",
        muted: guest.rsvp_status === "no",
      };
    }),
  };
}

/** The PDF file's bytes. */
export async function buildGuestAnswersPdf(input: GuestAnswersPdfInput, assets: PdfAssets): Promise<Uint8Array> {
  const title = titleWithWedding(t("Answers and phones"), input);
  const pdf = await createPdf(title, assets);
  titleBlock(pdf, t("Answers and phones"), input);
  drawTable(pdf, answersTable(input));
  return finish(pdf, title);
}

/** Builds the PDF and saves it through the browser's download. */
export const downloadGuestAnswersPdf = (input: GuestAnswersPdfInput): Promise<void> =>
  downloadPdf(t("answers-and-phones"), input, buildGuestAnswersPdf);
