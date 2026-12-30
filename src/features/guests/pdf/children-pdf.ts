/**
 * The children report as a PDF, in the app's look: how many children come,
 * what they eat, and one row per family (parents, answer, table, each
 * child's menu). Built in the browser from the guests the dashboard shows.
 * Sections follow one another on the same page, so the short ones don't leave
 * pages mostly empty.
 */
import { buildChildrenReport } from "../model/children-report";
import { countPeople, type ChildMenu } from "@/features/seating/model/seating";
import type { Guest, SeatingTable } from "@/shared/domain/records";
import { t, tn } from "@/shared/i18n";
import { eventTitleLine, finish, followingSection, numberBoxes, paragraph, titleBlock } from "@/shared/pdf/blocks";
import { COLORS } from "@/shared/pdf/colors";
import { downloadPdfFile, loadPdfAssets } from "@/shared/pdf/files";
import { createPdf, type Pdf, type PdfAssets } from "@/shared/pdf/pdf";

import { drawFamilies } from "./families-table";
import { drawPlaces } from "./places-table";

export interface ChildrenPdfInput {
  guests: Guest[];
  tables: SeatingTable[];
  /** "Saturday, 12 September 2027 at 17:00 · Restaurant", when known. */
  eventLine?: string | null;
  /** YYYY-MM-DD. */
  generatedOn: string;
}
type Report = ReturnType<typeof buildChildrenReport>;

const MENU_COUNT: Record<ChildMenu, [string, string]> = {
  child: ["{n} children's standard menu", "{n} children's standard menus"],
  vegetarian: ["{n} children's vegetarian menu", "{n} children's vegetarian menus"],
};

/** "2 children's menus, 1 vegetarian menu": a count per menu, in a fixed order. */
function menuSummary(counts: Record<ChildMenu, number>): string {
  const parts = (["child", "vegetarian"] as const)
    .filter((menu) => counts[menu] > 0)
    .map((menu) => tn(counts[menu], ...MENU_COUNT[menu]));
  return parts.join(", ") || "—";
}

function drawNumbers(pdf: Pdf, report: Report, guests: Guest[]): void {
  const { total, adults, children } = countPeople(guests.filter((guest) => guest.rsvp_status === "yes"));
  numberBoxes(pdf, [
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
      value: String(total),
      note: t("{adults} adults, {children} children", { adults, children }),
    },
  ]);
}

function drawMenus(pdf: Pdf, report: Report): void {
  followingSection(pdf, t("MENUS"), t("Children's menus"), 50);
  paragraph(pdf, `${t("Coming")}: ${menuSummary(report.menus)}`, { color: COLORS.ink });
  if (report.awaiting) paragraph(pdf, `${t("Awaiting reply")}: ${menuSummary(report.awaitingMenus)}`);
  paragraph(pdf, t("Children don't get drinks."), { size: 8 });
}

/** The PDF file's bytes. */
export async function buildChildrenPdf(input: ChildrenPdfInput, assets: PdfAssets): Promise<Uint8Array> {
  const { guests, tables, eventLine, generatedOn } = input;
  const title = t("Children and parents");
  const pdf = await createPdf(title, assets);
  const report = buildChildrenReport(guests);

  titleBlock(pdf, title, generatedOn, eventTitleLine(eventLine));
  drawNumbers(pdf, report, guests);
  drawPlaces(pdf, guests);
  drawMenus(pdf, report);
  drawFamilies(pdf, report.families, tables);
  return finish(pdf, title);
}

/** Builds the PDF and saves it through the browser's download. */
export async function downloadChildrenPdf(input: ChildrenPdfInput): Promise<void> {
  const bytes = await buildChildrenPdf(input, await loadPdfAssets(input));
  await downloadPdfFile(bytes, t("children-{date}.pdf", { date: input.generatedOn }));
}
