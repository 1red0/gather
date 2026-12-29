/**
 * The shared PDF writer's page breaks: a section starts on a new page
 * (without leaving a blank one), and a paragraph that does not fit in the
 * room left moves whole to the next page; only one taller than a page splits.
 */
import fs from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { paragraph, section } from "@/shared/pdf/blocks";
import { CONTENT_BOTTOM, MARGIN, PAGE_HEIGHT } from "@/shared/pdf/page";
import { createPdf, ensure, newPage } from "@/shared/pdf/pdf";

const fontDir = path.resolve(import.meta.dirname, "../public/fonts");
const fonts = {
  regular: fs.readFileSync(path.join(fontDir, "DejaVuSans.ttf")),
  bold: fs.readFileSync(path.join(fontDir, "DejaVuSans-Bold.ttf")),
};

describe("PDF writer", () => {
  it("starts each section on a new page, but never leaves a blank page", async () => {
    const pdf = await createPdf("Test", fonts);
    section(pdf, "FIRST", "On the first page");
    expect(pdf.doc.getPageCount()).toBe(1);
    paragraph(pdf, "A short line.");
    section(pdf, "SECOND", "On a new page");
    expect(pdf.doc.getPageCount()).toBe(2);
    // Nothing on this page yet: a block too tall for it does not add another.
    newPage(pdf);
    ensure(pdf, 10_000);
    expect(pdf.doc.getPageCount()).toBe(3);
  });

  it("moves a paragraph that does not fit whole to the next page", async () => {
    const pdf = await createPdf("Test", fonts);
    pdf.y = CONTENT_BOTTOM + 20;
    // A few lines, more than the 20 points left: all of them go on the next page.
    paragraph(pdf, "word ".repeat(60));
    expect(pdf.doc.getPageCount()).toBe(2);
    expect(pdf.y).toBeLessThan(PAGE_HEIGHT - MARGIN);
    expect(pdf.y).toBeGreaterThan(PAGE_HEIGHT - MARGIN - 60);
  });

  it("splits only a paragraph taller than a page", async () => {
    const pdf = await createPdf("Test", fonts);
    paragraph(pdf, "A first line.");
    // Large type, so a few words fill more than a page.
    paragraph(pdf, "word ".repeat(150), { size: 40 });
    expect(pdf.doc.getPageCount()).toBeGreaterThan(2);
  });
});
