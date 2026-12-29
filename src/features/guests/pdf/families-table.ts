/** The children report's table of families: parents, answer, table and each child's menu. */
import { parentNames, type ChildrenFamily } from "../model/children-report";
import { tableTitleById, type ChildMenu } from "@/features/seating/model/seating";
import type { SeatingTable } from "@/shared/domain/records";
import { t } from "@/shared/i18n";
import { followingSection, paragraph } from "@/shared/pdf/blocks";
import { COLORS } from "@/shared/pdf/colors";
import { rule, text } from "@/shared/pdf/draw";
import { CONTENT_BOTTOM, CONTENT_WIDTH, MARGIN } from "@/shared/pdf/page";
import { newPage, type Pdf } from "@/shared/pdf/pdf";
import { clean, wrapText } from "@/shared/pdf/words";

const MENU_LABEL: Record<ChildMenu, string> = {
  child: "children's standard menu",
  vegetarian: "children's vegetarian menu",
};
const STATUS_LABEL = { yes: "Coming", ceremony: "Ceremony only", pending: "Awaiting reply", no: "Not coming" } as const;

/** Column widths: parents, answer, table, children; the menus take the rest. */
const COLUMNS = [150, 70, 90, 40] as const;
const MENUS_WIDTH = CONTENT_WIDTH - COLUMNS.reduce((sum, width) => sum + width, 0);
const SIZE = 8.5;
const LINE = 11;
/** What the column headings take. */
const HEADER_HEIGHT = 18;

const columnLeft = (index: number) => MARGIN + COLUMNS.slice(0, index).reduce((sum, width) => sum + width, 0);

function drawHeader(pdf: Pdf): void {
  [t("Parents"), t("RSVP"), t("Table"), t("Children"), t("Menus")].forEach((label, index) =>
    text(pdf, label.toLocaleUpperCase(), columnLeft(index), { size: 7, font: pdf.bold, color: COLORS.muted }),
  );
  pdf.y -= 12;
  rule(pdf, { thickness: 0.75, color: COLORS.forest });
  pdf.y -= 6;
}

function tableLabel(tables: SeatingTable[], id: number | null): string {
  if (id == null) return t("No table");
  return tableTitleById(tables, id, (table) => (table.name ? clean(table.name) : null));
}

/** A family's row, wrapped to its columns, and the height it takes. */
function measureFamily({ regular }: Pdf, family: ChildrenFamily, tables: SeatingTable[]) {
  const wrapped = (value: string, width: number) => wrapText(value, regular, SIZE, width);
  const cells = [
    wrapped(parentNames(family), COLUMNS[0] - 8),
    wrapped(t(STATUS_LABEL[family.status]), COLUMNS[1] - 8),
    wrapped(tableLabel(tables, family.tableId), COLUMNS[2] - 8),
    [String(family.children)],
    family.menus.flatMap((menu, index) =>
      wrapped(`${t("Child {n}", { n: index + 1 })}: ${t(MENU_LABEL[menu])}`, MENUS_WIDTH),
    ),
  ];
  return { cells, height: Math.max(...cells.map((lines) => lines.length)) * LINE + 8 };
}

function drawFamily(pdf: Pdf, family: ChildrenFamily, tables: SeatingTable[]): void {
  const { cells, height } = measureFamily(pdf, family, tables);
  if (pdf.y - height < CONTENT_BOTTOM) {
    newPage(pdf);
    drawHeader(pdf);
  }
  cells.forEach((lines, index) => {
    const color = index === 1 && family.status !== "yes" ? COLORS.clay : COLORS.ink;
    const font = index === 3 ? pdf.bold : pdf.regular;
    lines.forEach((words, row) =>
      text(pdf, words, columnLeft(index), { size: SIZE, top: pdf.y - row * LINE, color, font }),
    );
  });
  pdf.y -= height;
  rule(pdf);
  pdf.y -= 6;
}

/** One row per family with children, under its heading. */
export function drawFamilies(pdf: Pdf, families: ChildrenFamily[], tables: SeatingTable[]): void {
  const first = families.at(0);
  const room = first ? HEADER_HEIGHT + measureFamily(pdf, first, tables).height : 12;
  followingSection(pdf, t("FAMILIES"), t("Children per invitation"), room);
  if (!first) return paragraph(pdf, t("No guest is bringing children."));
  drawHeader(pdf);
  for (const family of families) drawFamily(pdf, family, tables);
}
