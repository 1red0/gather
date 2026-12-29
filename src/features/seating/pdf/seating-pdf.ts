/**
 * The seating plan as a PDF file, laid out for A4 paper in the app's look:
 * a summary, one card per occupied table (numbered guests, vegetarian menus,
 * who has not replied yet), who still has no table, and an A–Z list of
 * guests with their table for finding a seat at the venue.
 *
 * Built in the browser with pdf-lib from the same guests and tables the
 * Seating page shows, in the chosen language.
 */
import type { RoomPlanData } from "@/lib/client/room-plan";
import { menuCounts } from "@/lib/client/seating";
import type { Guest, SeatingTable } from "@/lib/domain/records";
import { t, tn } from "@/lib/i18n";
import { eventTitleLine, finish, numberBoxes, paragraph, section, sectionHere, titleBlock } from "@/shared/pdf/blocks";
import { COLORS } from "@/shared/pdf/colors";
import { downloadPdfFile, loadPdfAssets } from "@/shared/pdf/files";
import { createPdf, type Pdf, type PdfAssets } from "@/shared/pdf/pdf";

import { isPending, menusOf, nameWithChildren, seatingSummary, type SeatedTable } from "../model/seated";
import { drawGuestIndex } from "./guest-index";
import { drawRoomPlan } from "./room-plan";
import { drawTableCards } from "./table-cards";
import { drawTableTiles } from "./table-tiles";

export interface SeatingPdfInput {
  tables: SeatingTable[];
  guests: Guest[];
  /** "Saturday, 12 September 2027 at 17:00 · Restaurant, Street 1", when known. */
  eventLine?: string | null;
  /** YYYY-MM-DD. */
  generatedOn: string;
  /** The room plan; left out, the PDF has no plan page. */
  room?: RoomPlanData | null;
}

/** Who the plan is about: the tables with guests, and the guests with and without a table. */
interface Seating {
  tables: SeatingTable[];
  seated: SeatedTable[];
  seatedGuests: Guest[];
  unseated: Guest[];
  /** How many of them haven't answered yet. */
  pending: number;
}

function seatingOf(tables: SeatingTable[], guests: Guest[]): Seating {
  const { seated, unseated } = seatingSummary(tables, guests);
  const seatedGuests = seated.flatMap((entry) => entry.guests);
  const pending = [...seatedGuests, ...unseated].filter(isPending).length;
  return { tables, seated, seatedGuests, unseated, pending };
}

function drawNumbers(pdf: Pdf, { tables, seated, seatedGuests, unseated, pending }: Seating): void {
  const empty = tables.length - seated.length;
  numberBoxes(pdf, [
    { label: t("Guests seated"), value: String(seatedGuests.length), note: menusOf(seatedGuests) },
    {
      label: t("Tables in use"),
      value: t("{used} of {total}", { used: seated.length, total: tables.length }),
      note: empty > 0 ? tn(empty, "{n} empty table", "{n} empty tables") : undefined,
    },
    { label: t("Without a table"), value: String(unseated.length), note: t("Coming or not replied yet") },
  ]);
  const { standard, vegetarian, child, childVegetarian } = menuCounts([...seatedGuests, ...unseated]);
  numberBoxes(pdf, [
    { label: t("Standard menus"), value: String(standard) },
    { label: t("Vegetarian menus"), value: String(vegetarian) },
    { label: t("Children's menus"), value: String(child + childVegetarian) },
    { label: t("Awaiting reply"), value: String(pending), note: pending ? t("marked * in this plan") : undefined },
  ]);
}

function drawUnseated(pdf: Pdf, unseated: Guest[]): void {
  if (!unseated.length) return;
  sectionHere(pdf, t("STILL TO SEAT"), `${t("Without a table")} (${unseated.length})`);
  const names = unseated.map((guest) => `${nameWithChildren(guest)}${isPending(guest) ? " *" : ""}`);
  paragraph(pdf, names.join(", "), { color: COLORS.ink });
}

function drawTables(pdf: Pdf, { tables, seated, pending }: Seating): void {
  section(pdf, t("AT THE TABLES"), t("Tables"));
  if (seated.length) drawTableCards(pdf, seated);
  else paragraph(pdf, tables.length ? t("No one is seated yet.") : t("No tables yet"));
  if (!pending) return;
  pdf.y -= 2;
  paragraph(pdf, `* ${t("has not replied yet")}`, { size: 7.5 });
}

/** The PDF file's bytes. */
export async function buildSeatingPdf(input: SeatingPdfInput, assets: PdfAssets): Promise<Uint8Array> {
  const { tables, guests, room } = input;
  const title = t("Seating plan");
  const pdf = await createPdf(title, assets);
  const seating = seatingOf(tables, guests);

  // The first page: the summary, the menus, every table at a glance and who still has no table.
  titleBlock(pdf, title, input.generatedOn, eventTitleLine(input.eventLine));
  drawNumbers(pdf, seating);
  if (tables.length) {
    sectionHere(pdf, t("AT A GLANCE"), t("Tables at a glance"));
    drawTableTiles(pdf, tables, seating.seated);
  }
  drawUnseated(pdf, seating.unseated);

  if (room && tables.length) {
    // A page of its own, as large as the page allows.
    section(pdf, t("FROM ABOVE"), t("Room plan"));
    drawRoomPlan(pdf, tables, guests, room);
  }
  drawTables(pdf, seating);
  if (seating.seated.length) {
    section(pdf, t("FIND A SEAT"), t("Guests A to Z"));
    drawGuestIndex(pdf, seating.seated);
  }
  return finish(pdf, title);
}

/** Builds the PDF and saves it through the browser's download. */
export async function downloadSeatingPdf(input: SeatingPdfInput): Promise<void> {
  const bytes = await buildSeatingPdf(input, await loadPdfAssets());
  await downloadPdfFile(bytes, t("seating-plan-{date}.pdf", { date: input.generatedOn }));
}
