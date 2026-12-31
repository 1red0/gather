/** What every PDF says about whose it is: under its title, at the foot of its pages and in its file's name. */
import { formatDate } from "@/shared/client/format";
import { locale, t } from "@/shared/i18n";

import { COLORS } from "./colors";
import { rule, text, textRight } from "./draw";
import { paragraph, title } from "./blocks";
import { MARGIN, PAGE_WIDTH } from "./page";
import type { Pdf } from "./pdf";
import { clean } from "./words";

export interface AboutWedding {
  /** As the couple named it: "Nunta Ilinca și Matei". */
  weddingName?: string | null;
  /** YYYY-MM-DD, when known. */
  eventDate?: string | null;
  /** "Saturday, 12 September 2027 at 17:00 · Restaurant, Street 1", when known. */
  eventLine?: string | null;
  /** YYYY-MM-DD. */
  generatedOn: string;
}

/** "Seating plan · Nunta Ilinca și Matei": the document's title and whose it is. */
export const titleWithWedding = (name: string, { weddingName }: AboutWedding): string =>
  [name, clean(weddingName)].filter(Boolean).join(" · ");

/** Whose wedding it is, then when and where; nothing about what isn't known. */
function aboutLines(pdf: Pdf, { weddingName, eventLine }: AboutWedding): void {
  const when = clean(eventLine).replace(/^./u, (first) => first.toLocaleUpperCase(locale()));
  for (const { words, font } of [
    { words: clean(weddingName), font: pdf.bold },
    { words: when, font: pdf.regular },
  ]) {
    if (!words) continue;
    paragraph(pdf, words, { size: 10, color: COLORS.ink, font });
    pdf.y -= 2;
  }
}

/** "GATHER" and the date, the document's title, whose wedding it is, then a few lines under it. */
export function titleBlock(pdf: Pdf, name: string, about: AboutWedding, lines: string[] = []): void {
  text(pdf, "GATHER", MARGIN, { size: 8, font: pdf.bold, color: COLORS.leaf });
  const made = t("Generated on {date}", { date: formatDate(about.generatedOn) });
  const style = { size: 8, color: COLORS.muted };
  // The corner is the drawing's when there is one.
  if (pdf.art && pdf.art.look !== "plain")
    text(pdf, made, MARGIN + pdf.bold.widthOfTextAtSize("GATHER", 8) + 10, style);
  else textRight(pdf, made, PAGE_WIDTH - MARGIN, style);
  pdf.y -= 16;
  // In script it grows less than the other titles do: the date stands right above it.
  title(pdf, name, 24, 1.15);
  pdf.y -= 32;
  aboutLines(pdf, about);
  for (const words of lines) paragraph(pdf, words, { size: 8 });
  pdf.y -= 4;
  rule(pdf, { thickness: 1.5, color: COLORS.forest });
  pdf.y -= 12;
}
