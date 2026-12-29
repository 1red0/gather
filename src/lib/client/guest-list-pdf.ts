/**
 * The guest list as a PDF: one A–Z list of names with their table, with the
 * groom, the bride and the godparents in a small part of their own at its
 * top. Guests who declined are left out. Built in the browser from the guests
 * the Guests page shows.
 */
import type { ApiRecord } from "@/lib/client/api";
import { statusOf } from "@/lib/client/children-report";
import { choiceLabel, isCouple, isSpecialGuest } from "@/lib/client/resources";
import { buildParties, childrenOf, countPeople, describePeople } from "@/lib/client/seating";
import { locale, t, tn } from "@/lib/i18n";

import {
  CONTENT_BOTTOM,
  CONTENT_WIDTH,
  COLORS,
  MARGIN,
  clean,
  createPdf,
  downloadPdfFile,
  loadPdfAssets,
  type PdfAssets,
  type PdfWriter,
} from "./pdf-kit";

export interface GuestListPdfInput {
  /** Every guest, with their table's number as `table_number`. */
  guests: ApiRecord[];
  /** "Saturday, 12 September 2027 at 17:00 · Restaurant", when known. */
  eventLine?: string | null;
  /** YYYY-MM-DD. */
  generatedOn: string;
}

export interface ListedGuest {
  name: string;
  /** Bride or groom, and the children who come with them. */
  note: string | null;
  /** Their table's number, once they are seated. */
  table: number | null;
}

const ROLE_ORDER = ["groom", "bride", "godparent"];

/** Who is on the list: the groom, the bride and the godparents, then everyone else by name. */
export function buildGuestList(guests: ApiRecord[]) {
  // Plus-ones sit where their guest does.
  const tables = new Map<number, number | null>();
  for (const party of buildParties(guests)) {
    const table = party.tableId == null ? null : Number(party.holder.table_number ?? party.tableId);
    for (const member of party.members) tables.set(member.id, table);
  }
  const collator = new Intl.Collator(locale());
  const listed = guests
    .filter((guest) => statusOf(guest) !== "no")
    .sort((a, b) => collator.compare(clean(a.name), clean(b.name)));
  const entry = (guest: ApiRecord): ListedGuest => {
    const children = childrenOf(guest);
    const notes = [
      isCouple(guest.guest_type) ? choiceLabel("guest_type", guest.guest_type) : null,
      children ? tn(children, "+{n} child", "+{n} children") : null,
    ].filter(Boolean);
    return { name: clean(guest.name), note: notes.join(" · ") || null, table: tables.get(guest.id) ?? null };
  };
  const role = (guest: ApiRecord) => ROLE_ORDER.indexOf(String(guest.guest_type));
  return {
    listed,
    weddingParty: listed
      .filter((guest) => isSpecialGuest(guest.guest_type))
      .sort((a, b) => role(a) - role(b))
      .map(entry),
    others: listed.filter((guest) => !isSpecialGuest(guest.guest_type)).map(entry),
  };
}

const COLUMNS = 2;
const COLUMN_GAP = 24;
const COLUMN_WIDTH = (CONTENT_WIDTH - COLUMN_GAP * (COLUMNS - 1)) / COLUMNS;
const SIZE = 9.5;
const NOTE_SIZE = 8;
const LINE = 12;
/** A small heading and the room under it. */
const HEADING = 20;

/** A guest's row, its name wrapped beside the table, and the height it takes. */
function measureRow(w: PdfWriter, guest: ListedGuest) {
  const table = guest.table == null ? null : t("Table {id}", { id: guest.table });
  const width = COLUMN_WIDTH - (table ? w.bold.widthOfTextAtSize(table, SIZE) + 12 : 0);
  const lines = w.wrap(guest.name, w.regular, SIZE, width);
  // After the name when there is room, below it otherwise.
  const after = w.regular.widthOfTextAtSize(lines[lines.length - 1], SIZE) + 6;
  const below = guest.note !== null && after + w.regular.widthOfTextAtSize(guest.note, NOTE_SIZE) > width;
  return { ...guest, table, lines, after, below, height: (lines.length + (below ? 1 : 0)) * LINE + 6 };
}
type Row = ReturnType<typeof measureRow>;

/** Fills columns of `height` from the top, one after the other, with as many rows as fit. */
function fillColumns(rows: Row[], height: number): Row[][] {
  const columns: Row[][] = [];
  let next = 0;
  while (columns.length < COLUMNS && next < rows.length) {
    const column: Row[] = [];
    let used = 0;
    while (next < rows.length && (!column.length || used + rows[next].height <= height)) {
      used += rows[next].height;
      column.push(rows[next++]);
    }
    columns.push(column);
  }
  return columns;
}

const heightOf = (rows: Row[]) => rows.reduce((sum, row) => sum + row.height, 0);

function drawRow(w: PdfWriter, row: Row, x: number, top: number) {
  row.lines.forEach((line, index) => w.text(line, x, SIZE, { top: top - 3 - index * LINE }));
  if (row.note) {
    const line = row.below ? row.lines.length : row.lines.length - 1;
    // Smaller than the name, on the same baseline.
    w.text(row.note, row.below ? x : x + row.after, NOTE_SIZE, {
      color: COLORS.muted,
      top: top - 3 - line * LINE - (SIZE - NOTE_SIZE),
    });
  }
  if (row.table) w.textRight(row.table, x + COLUMN_WIDTH, SIZE, { font: w.bold, color: COLORS.forest, top: top - 3 });
  w.page.drawLine({
    start: { x, y: top - row.height },
    end: { x: x + COLUMN_WIDTH, y: top - row.height },
    thickness: 0.4,
    color: COLORS.line,
  });
}

/** One part of the list under its small heading, read down each column; the last page's columns end level. */
function drawPart(w: PdfWriter, heading: string, guests: ListedGuest[]) {
  let rows = guests.map((guest) => measureRow(w, guest));
  w.ensure(HEADING + Math.max(...rows.map((row) => row.height)));
  w.text(heading, MARGIN, 10.5, { font: w.bold, color: COLORS.forest });
  w.y -= HEADING;
  while (rows.length) {
    const space = w.y - CONTENT_BOTTOM;
    let columns = fillColumns(rows, space);
    if (columns.flat().length === rows.length) {
      // All that is left fits here: the shortest columns that hold it.
      let height = heightOf(rows) / COLUMNS;
      while (height < space && fillColumns(rows, height).flat().length < rows.length) height += 1;
      columns = fillColumns(rows, Math.min(height, space));
    }
    columns.forEach((column, index) => {
      let top = w.y;
      for (const row of column) {
        drawRow(w, row, MARGIN + index * (COLUMN_WIDTH + COLUMN_GAP), top);
        top -= row.height;
      }
    });
    w.y -= Math.max(...columns.map(heightOf));
    rows = rows.slice(columns.flat().length);
    if (rows.length) w.newPage();
  }
}

export async function buildGuestListPdf(input: GuestListPdfInput, fonts: PdfAssets): Promise<Uint8Array> {
  const title = t("Guest list");
  const w = await createPdf(title, fonts);
  const { listed, weddingParty, others } = buildGuestList(input.guests);
  const awaiting = listed.filter((guest) => statusOf(guest) === "pending").length;

  w.titleBlock(title, input.generatedOn, [
    ...(input.eventLine
      ? [
          {
            text: clean(input.eventLine).replace(/^./u, (first) => first.toLocaleUpperCase(locale())),
            size: 10,
            strong: true,
          },
        ]
      : []),
    ...(listed.length
      ? [
          {
            text: [
              describePeople(countPeople(listed)),
              awaiting ? tn(awaiting, "{n} guest has not replied yet", "{n} guests have not replied yet") : null,
            ]
              .filter(Boolean)
              .join(" · "),
          },
        ]
      : []),
  ]);

  if (!listed.length) w.paragraph(t("No guests yet"));
  if (weddingParty.length) {
    drawPart(w, t("The couple and the godparents"), weddingParty);
    w.y -= 22;
  }
  if (others.length) drawPart(w, t("Guests A to Z"), others);

  w.footers(`Gather · ${title}`);
  return w.doc.save();
}

/** Builds the PDF and saves it through the browser's download. */
export async function downloadGuestListPdf(input: GuestListPdfInput): Promise<void> {
  const bytes = await buildGuestListPdf(input, await loadPdfAssets());
  await downloadPdfFile(bytes, t("guest-list-{date}.pdf", { date: input.generatedOn }));
}
