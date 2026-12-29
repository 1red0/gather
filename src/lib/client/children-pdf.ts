/**
 * The children report as a PDF, in the app's look: how many children come,
 * what they eat, and one row per family (parents, answer, table, each
 * child's menu). Built in the browser from the guests the dashboard shows.
 * Sections follow one another on the same page, so the short ones don't leave
 * pages mostly empty.
 */
import type { Guest, SeatingTable } from "@/lib/domain/records";
import { buildChildrenReport, parentNames, type ChildrenFamily } from "@/lib/client/children-report";
import {
  countPeople,
  describePeople,
  placeHeadcounts,
  tableTitleById,
  type ChildMenu,
  type PeopleCount,
  type Place,
} from "@/lib/client/seating";
import { t, tn } from "@/lib/i18n";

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

export interface ChildrenPdfInput {
  guests: Guest[];
  tables: SeatingTable[];
  /** "Saturday, 12 September 2027 at 17:00 · Restaurant", when known. */
  eventLine?: string | null;
  /** YYYY-MM-DD. */
  generatedOn: string;
}

const MENU_LABEL: Record<ChildMenu, string> = {
  child: "children's standard menu",
  vegetarian: "children's vegetarian menu",
};
const MENU_COUNT: Record<ChildMenu, [string, string]> = {
  child: ["{n} children's standard menu", "{n} children's standard menus"],
  vegetarian: ["{n} children's vegetarian menu", "{n} children's vegetarian menus"],
};
const STATUS_LABEL = { yes: "Coming", ceremony: "Ceremony only", pending: "Awaiting reply", no: "Not coming" } as const;

/** "2 children's menus, 1 vegetarian menu": a count per menu, in a fixed order. */
function menuSummary(counts: Record<ChildMenu, number>): string {
  const parts = (["child", "vegetarian"] as ChildMenu[])
    .filter((menu) => counts[menu] > 0)
    .map((menu) => tn(counts[menu], ...MENU_COUNT[menu]));
  return parts.length ? parts.join(", ") : "—";
}

const tableLabel = (tables: SeatingTable[], id: number | null) => {
  if (id == null) return t("No table");
  return tableTitleById(tables, id, (table) => (table.name ? clean(table.name) : null));
};

// Column widths: parents, answer, table, children, menus.
const COLUMNS = [150, 70, 90, 40] as const;
const SIZE = 8.5;
const LINE = 11;
/** What the families' column headings take. */
const HEADER_HEIGHT = 18;

function drawHeader(w: PdfWriter) {
  const labels = [t("Parents"), t("RSVP"), t("Table"), t("Children"), t("Menus")];
  let x = MARGIN;
  labels.forEach((label, index) => {
    w.text(label.toLocaleUpperCase(), x, 7, { font: w.bold, color: COLORS.muted });
    x += COLUMNS[index] ?? 0;
  });
  w.y -= 12;
  w.rule(0.75, COLORS.forest);
  w.y -= 6;
}

/** A family's row, wrapped to its columns, and the height it takes. */
function measureFamily(w: PdfWriter, family: ChildrenFamily, tables: SeatingTable[]) {
  const menusWidth = CONTENT_WIDTH - COLUMNS.reduce((sum, width) => sum + width, 0);
  const cells = [
    w.wrap(parentNames(family), w.regular, SIZE, COLUMNS[0] - 8),
    w.wrap(t(STATUS_LABEL[family.status]), w.regular, SIZE, COLUMNS[1] - 8),
    w.wrap(tableLabel(tables, family.tableId), w.regular, SIZE, COLUMNS[2] - 8),
    [String(family.children)],
    family.menus.flatMap((menu, index) =>
      w.wrap(`${t("Child {n}", { n: index + 1 })}: ${t(MENU_LABEL[menu])}`, w.regular, SIZE, menusWidth),
    ),
  ];
  return { cells, height: Math.max(...cells.map((lines) => lines.length)) * LINE + 8 };
}

function drawFamily(w: PdfWriter, family: ChildrenFamily, tables: SeatingTable[]) {
  const { cells, height } = measureFamily(w, family, tables);
  if (w.y - height < CONTENT_BOTTOM) {
    w.newPage();
    drawHeader(w);
  }
  let x = MARGIN;
  cells.forEach((lines, index) => {
    const color = index === 1 && family.status !== "yes" ? COLORS.clay : COLORS.ink;
    const font = index === 3 ? w.bold : w.regular;
    lines.forEach((line, row) => w.text(line, x, SIZE, { top: w.y - row * LINE, color, font }));
    x += COLUMNS[index] ?? 0;
  });
  w.y -= height;
  w.rule();
  w.y -= 6;
}

const PLACE_LABEL: Record<Place, string> = { city_hall: "City Hall", church: "Church", restaurant: "Restaurant" };
const PLACE_COLUMNS = [120, 110, 110, 85] as const;

/** How many people come to each place, children included. */
function drawPlaces(w: PdfWriter, guests: Guest[]) {
  // Room for the whole table: its headings, a row per place (counts may wrap) and the note.
  w.flowSection(t("HEAD COUNT"), t("Who comes where"), 160);
  const labels = [t("Place"), t("Coming"), t("Awaiting reply"), t("Not coming"), t("Invited")];
  const cell = (people: PeopleCount) =>
    people.children ? `${people.total} (${describePeople(people)})` : String(people.total);
  const row = (cells: string[], header: boolean) => {
    const size = header ? 7 : SIZE;
    const columns = cells.map((text, index) => {
      const width = PLACE_COLUMNS[index] ?? CONTENT_WIDTH - PLACE_COLUMNS.reduce((sum, item) => sum + item, 0);
      const font = header || index === 0 ? w.bold : w.regular;
      return { width, font, lines: w.wrap(header ? text.toLocaleUpperCase() : text, font, size, width - 6) };
    });
    const height = (Math.max(...columns.map(({ lines }) => lines.length)) - 1) * LINE + (header ? 12 : 16);
    w.ensure(height);
    let x = MARGIN;
    for (const { width, font, lines } of columns) {
      lines.forEach((line, index) =>
        w.text(line, x, size, { top: w.y - index * LINE, font, color: header ? COLORS.muted : COLORS.ink }),
      );
      x += width;
    }
    w.y -= height;
    w.rule(header ? 0.75 : 0.5, header ? COLORS.forest : COLORS.line);
    w.y -= 6;
  };
  row(labels, true);
  for (const count of placeHeadcounts(guests)) {
    row(
      [
        t(PLACE_LABEL[count.place]),
        cell(count.coming),
        cell(count.awaiting),
        cell(count.notComing),
        cell(count.invited),
      ],
      false,
    );
  }
  w.paragraph(
    t(
      "A plus-one and children come with their guest to every place the guest said yes to. Menus are only for the restaurant.",
    ),
    8,
  );
}

/** The PDF file's bytes. */
export async function buildChildrenPdf(input: ChildrenPdfInput, fonts: PdfAssets): Promise<Uint8Array> {
  const title = t("Children and parents");
  const w = await createPdf(title, fonts);
  const report = buildChildrenReport(input.guests);
  const confirmed = countPeople(input.guests.filter((guest) => guest.rsvp_status === "yes"));

  w.titleBlock(
    title,
    input.generatedOn,
    input.eventLine ? [{ text: clean(input.eventLine), size: 10, strong: true }] : [],
  );
  w.stats([
    {
      label: t("Children coming"),
      value: String(report.coming),
      note: report.ceremonyOnly ? t("{n} at a ceremony only", { n: report.ceremonyOnly }) : undefined,
    },
    {
      label: t("Awaiting reply"),
      value: String(report.awaiting),
      note: tn(report.awaiting, "{n} child not confirmed yet", "{n} children not confirmed yet"),
    },
    {
      label: t("Families with children"),
      value: String(report.families.length),
      note: report.notComing ? tn(report.notComing, "{n} child not coming", "{n} children not coming") : undefined,
    },
    {
      label: t("Guests coming"),
      value: String(confirmed.total),
      note: t("{adults} adults, {children} children", { adults: confirmed.adults, children: confirmed.children }),
    },
  ]);

  drawPlaces(w, input.guests);

  w.flowSection(t("MENUS"), t("Children's menus"), 50);
  w.paragraph(`${t("Coming")}: ${menuSummary(report.menus)}`, 9, COLORS.ink);
  if (report.awaiting) w.paragraph(`${t("Awaiting reply")}: ${menuSummary(report.awaitingMenus)}`, 9, COLORS.muted);
  w.paragraph(t("Children don't get drinks."), 8);

  const [first] = report.families;
  w.flowSection(
    t("FAMILIES"),
    t("Children per invitation"),
    first ? HEADER_HEIGHT + measureFamily(w, first, input.tables).height : 12,
  );
  if (!report.families.length) {
    w.paragraph(t("No guest is bringing children."), 9);
  } else {
    drawHeader(w);
    for (const family of report.families) drawFamily(w, family, input.tables);
  }

  w.footers(`Gather · ${title}`);
  return w.doc.save();
}

/** Builds the PDF and saves it through the browser's download. */
export async function downloadChildrenPdf(input: ChildrenPdfInput): Promise<void> {
  const bytes = await buildChildrenPdf(input, await loadPdfAssets());
  await downloadPdfFile(bytes, t("children-{date}.pdf", { date: input.generatedOn }));
}
