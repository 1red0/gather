/** The children report's table of how many people come to each place, children included. */
import { describePeople, placeHeadcounts, type PeopleCount, type Place } from "@/features/seating/model/seating";
import type { Guest } from "@/shared/domain/records";
import { t } from "@/shared/i18n";
import { followingSection, paragraph } from "@/shared/pdf/blocks";
import { COLORS } from "@/shared/pdf/colors";
import { rule, text } from "@/shared/pdf/draw";
import { CONTENT_WIDTH, MARGIN } from "@/shared/pdf/page";
import { ensure, type Pdf } from "@/shared/pdf/pdf";
import { wrapText } from "@/shared/pdf/words";
import { itemAt } from "@/shared/item-at";

const PLACE_LABEL: Record<Place, string> = { city_hall: "City Hall", church: "Church", restaurant: "Restaurant" };
/** Column widths; the last one takes the rest. */
const COLUMNS = [120, 110, 110, 85] as const;
const WIDTHS = [...COLUMNS, CONTENT_WIDTH - COLUMNS.reduce((sum, width) => sum + width, 0)];
const LINE = 11;

/** How a row looks: its text, the room below its lines, and the line under it. */
const ROW = {
  get header() {
    return { size: 7, below: 12, color: COLORS.muted, rule: { thickness: 0.75, color: COLORS.forest } };
  },
  get place() {
    return { size: 8.5, below: 16, color: COLORS.ink, rule: {} };
  },
};

function drawRow(pdf: Pdf, cells: string[], kind: keyof typeof ROW): void {
  const { size, below, color, rule: lineStyle } = ROW[kind];
  const fontOf = (index: number) => (kind === "header" || index === 0 ? pdf.bold : pdf.regular);
  const wrapped = cells.map((words, index) => wrapText(words, fontOf(index), size, itemAt(WIDTHS, index) - 6));
  const height = (Math.max(...wrapped.map((lines) => lines.length)) - 1) * LINE + below;
  ensure(pdf, height);
  let x = MARGIN;
  wrapped.forEach((lines, column) => {
    lines.forEach((words, row) => text(pdf, words, x, { size, color, font: fontOf(column), top: pdf.y - row * LINE }));
    x += itemAt(WIDTHS, column);
  });
  pdf.y -= height;
  rule(pdf, lineStyle);
  pdf.y -= 6;
}

const countOf = (people: PeopleCount) =>
  people.children ? `${people.total} (${describePeople(people)})` : String(people.total);

export function drawPlaces(pdf: Pdf, guests: Guest[]): void {
  // Room for the whole table: its headings, a row per place (counts may wrap) and the note.
  followingSection(pdf, t("HEAD COUNT"), t("Who comes where"), 160);
  const labels = [t("Place"), t("Coming"), t("Awaiting reply"), t("Not coming"), t("Invited")];
  drawRow(
    pdf,
    labels.map((label) => label.toLocaleUpperCase()),
    "header",
  );
  for (const { place, coming, awaiting, notComing, invited } of placeHeadcounts(guests))
    drawRow(pdf, [t(PLACE_LABEL[place]), ...[coming, awaiting, notComing, invited].map(countOf)], "place");
  paragraph(
    pdf,
    t(
      "A plus-one and children come with their guest to every place the guest said yes to. Menus are only for the restaurant.",
    ),
    { size: 8 },
  );
}
