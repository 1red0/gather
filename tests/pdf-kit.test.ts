/**
 * The shared PDF writer's page breaks: a section starts on a new page
 * (without leaving a blank one), and a paragraph that does not fit in the
 * room left moves whole to the next page; only one taller than a page splits.
 */
import fs from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { CONTENT_BOTTOM, MARGIN, PAGE_HEIGHT, createPdf } from "@/lib/client/pdf-kit";

const fontDir = path.resolve(import.meta.dirname, "../public/fonts");
const fonts = {
  regular: fs.readFileSync(path.join(fontDir, "DejaVuSans.ttf")),
  bold: fs.readFileSync(path.join(fontDir, "DejaVuSans-Bold.ttf")),
};

describe("PDF writer", () => {
  it("starts each section on a new page, but never leaves a blank page", async () => {
    const w = await createPdf("Test", fonts);
    w.section("FIRST", "On the first page");
    expect(w.doc.getPageCount()).toBe(1);
    w.paragraph("A short line.");
    w.section("SECOND", "On a new page");
    expect(w.doc.getPageCount()).toBe(2);
    // Nothing on this page yet: a block too tall for it does not add another.
    w.newPage();
    w.ensure(10_000);
    expect(w.doc.getPageCount()).toBe(3);
  });

  it("moves a paragraph that does not fit whole to the next page", async () => {
    const w = await createPdf("Test", fonts);
    w.y = CONTENT_BOTTOM + 20;
    // A few lines, more than the 20 points left: all of them go on the next page.
    w.paragraph("word ".repeat(60));
    expect(w.doc.getPageCount()).toBe(2);
    expect(w.y).toBeLessThan(PAGE_HEIGHT - MARGIN);
    expect(w.y).toBeGreaterThan(PAGE_HEIGHT - MARGIN - 60);
  });

  it("splits only a paragraph taller than a page", async () => {
    const w = await createPdf("Test", fonts);
    w.paragraph("A first line.");
    // Large type, so a few words fill more than a page.
    w.paragraph("word ".repeat(150), 40);
    expect(w.doc.getPageCount()).toBeGreaterThan(2);
  });
});
