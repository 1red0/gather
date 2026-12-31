/**
 * The seating plan as a PDF file, laid out for A4 paper in the app's look:
 * a summary, one card per occupied table (numbered guests, vegetarian menus,
 * who has not replied yet), who still has no table, and an A–Z list of
 * guests with their table for finding a seat at the venue.
 *
 * Built in the browser with pdf-lib from the same guests and tables the
 * Seating page shows, in the chosen language.
 */
import type { RoomPlanData } from "../model/room/types";
import { countPeople, describePeople, menuCounts, type MenuCounts } from "../model/seating";
import type { Guest, SeatingTable } from "@/shared/domain/records";
import { t, tn } from "@/shared/i18n";
import { eventTitleLine, finish, numberBoxes, paragraph, section, sectionHere, titleBlock } from "@/shared/pdf/blocks";
import { COLORS } from "@/shared/pdf/colors";
import { downloadPdfFile, loadPdfAssets } from "@/shared/pdf/files";
import { createPdf, type Pdf, type PdfAssets } from "@/shared/pdf/pdf";
import { clean } from "@/shared/pdf/words";

import { isPending, nameWithChildren, seatingSummary, type SeatedTable } from "../model/seated";
import { drawGuestIndex } from "./guest-index";
import { roomOnPaper } from "./room-on-paper";
import { drawRoomPlan } from "./room-plan";
import { drawRoomSetup } from "./room-setup";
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
  /** Those of them who haven't answered yet. */
  pending: Guest[];
}

function seatingOf(tables: SeatingTable[], guests: Guest[]): Seating {
  const { seated, unseated } = seatingSummary(tables, guests);
  const seatedGuests = seated.flatMap((entry) => entry.guests);
  const pending = [...seatedGuests, ...unseated].filter(isPending);
  return { tables, seated, seatedGuests, unseated, pending };
}

/** How many are sure, for the restaurant to cook by; nothing when everyone has answered. */
const sureNote = (all: number, waiting: number, pending: Guest[]) =>
  pending.length ? t("{sure} confirmed, {waiting} awaiting reply", { sure: all - waiting, waiting }) : undefined;

/** The people count with their children, as chairs and plates are counted. */
function drawNumbers(pdf: Pdf, { tables, seated, seatedGuests, unseated, pending }: Seating): void {
  const empty = tables.length - seated.length;
  const [atTables, noTable, waiting] = [countPeople(seatedGuests), countPeople(unseated), countPeople(pending)];
  numberBoxes(pdf, [
    { label: t("Guests seated"), value: String(atTables.total), note: describePeople(atTables) },
    {
      label: t("Tables in use"),
      value: t("{used} of {total}", { used: seated.length, total: tables.length }),
      note: empty > 0 ? tn(empty, "{n} empty table", "{n} empty tables") : undefined,
    },
    {
      label: t("Without a table"),
      value: String(noTable.total),
      note: noTable.total ? `${describePeople(noTable)}. ${t("Coming or not replied yet")}` : undefined,
    },
  ]);
  const all = menuCounts([...seatedGuests, ...unseated]);
  const unsure = menuCounts(pending);
  const children = ({ child, childVegetarian }: MenuCounts) => child + childVegetarian;
  numberBoxes(pdf, [
    { label: t("Standard menus"), value: String(all.standard), note: sureNote(all.standard, unsure.standard, pending) },
    {
      label: t("Vegetarian menus"),
      value: String(all.vegetarian),
      note: sureNote(all.vegetarian, unsure.vegetarian, pending),
    },
    {
      label: t("Children's menus"),
      value: String(children(all)),
      note: sureNote(children(all), children(unsure), pending),
    },
    {
      label: t("Awaiting reply"),
      value: String(waiting.total),
      note: waiting.total ? `${describePeople(waiting)}, ${t("marked * in this plan")}` : undefined,
    },
  ]);
}

/** Who can't eat everything, on the first page, so that the kitchen doesn't look for them table by table. */
function drawDiets(pdf: Pdf, { seated, unseated }: Seating): void {
  const said = (guests: Guest[], place: string) =>
    guests.flatMap((guest) => (guest.diet ? [`${clean(guest.name)} (${place}): ${clean(guest.diet)}`] : []));
  const diets = [
    ...seated.flatMap(({ title, guests }) => said(guests, title)),
    ...said(unseated, t("No table").toLowerCase()),
  ];
  if (!diets.length) return;
  sectionHere(pdf, t("FOR THE KITCHEN"), `${t("Allergies and diets")} (${diets.length})`);
  for (const diet of diets) paragraph(pdf, diet, { color: COLORS.ink });
}

function drawUnseated(pdf: Pdf, unseated: Guest[]): void {
  if (!unseated.length) return;
  sectionHere(pdf, t("STILL TO SEAT"), `${t("Without a table")} (${countPeople(unseated).total})`);
  const names = unseated.map((guest) => `${nameWithChildren(guest)}${isPending(guest) ? " *" : ""}`);
  paragraph(pdf, names.join(", "), { color: COLORS.ink });
}

function drawTables(pdf: Pdf, { tables, seated, pending }: Seating): void {
  section(pdf, t("AT THE TABLES"), t("Tables"));
  if (seated.length) drawTableCards(pdf, seated);
  else paragraph(pdf, tables.length ? t("No one is seated yet.") : t("No tables yet"));
  if (!pending.length) return;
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
  drawDiets(pdf, seating);
  if (tables.length) {
    sectionHere(pdf, t("AT A GLANCE"), t("Tables at a glance"));
    drawTableTiles(pdf, tables, seating.seated);
  }
  drawUnseated(pdf, seating.unseated);

  if (room && tables.length) {
    const plan = roomOnPaper(tables, guests, room);
    drawRoomPlan(pdf, plan);
    drawRoomSetup(pdf, plan);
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
  const bytes = await buildSeatingPdf(input, await loadPdfAssets(input));
  await downloadPdfFile(bytes, t("seating-plan-{date}.pdf", { date: input.generatedOn }));
}
