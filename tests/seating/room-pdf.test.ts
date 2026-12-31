/** The pages of the seating PDF that a restaurant sets the room up from. */
import { PDFDocument } from "pdf-lib";
import { beforeEach, describe, expect, it } from "vitest";

import { buildSeatingPdf, type SeatingPdfInput } from "@/features/seating/pdf/seating-pdf";
import type { PlanFeature } from "@/features/seating/model/room/types";
import { setCurrentLang } from "@/shared/i18n";
import { itemAt } from "@/shared/item-at";
import { aGuest, aTable } from "../support/records";
import { FONTS, pageTexts, placedText, readPages } from "../support/pdf";

const feature = (id: number, kind: string, more: Partial<PlanFeature> = {}): PlanFeature => ({
  id,
  kind,
  label: null,
  x: 10,
  y: 7,
  width: 4,
  length: 3,
  rotation: 0,
  ...more,
});

const plan = (features: PlanFeature[] = [], room = { width: 24, length: 16 }): SeatingPdfInput => ({
  tables: [
    aTable({ id: 1, table_type: "wedding_party", capacity: 4, plan_x: 12, plan_y: 2 }),
    aTable({ id: 2, table_type: "guests", capacity: 10, plan_x: 4, plan_y: 5.5 }),
    aTable({ id: 3, table_type: "guests", capacity: 10, plan_x: 4, plan_y: 11 }),
  ],
  guests: [
    aGuest({ id: 1, name: "Ana Maria Dobre", table_id: 2, rsvp_status: "yes", children_count: 2 }),
    aGuest({ id: 2, name: "Zoe Albu", table_id: 2, rsvp_status: "yes" }),
  ],
  generatedOn: "2026-12-17",
  room: { ...room, saved: true, features },
});

/** Where each text of the page with the plan stands. */
const onPlanPage = async (input: SeatingPdfInput) =>
  itemAt(await readPages(await buildSeatingPdf(input, FONTS), placedText), 1);

beforeEach(() => setCurrentLang("en"));

describe("the room in the seating PDF", () => {
  it("lies on its side for a wide room and stands for a tall one", async () => {
    const isWide = async (input: SeatingPdfInput) => {
      const { width, height } = (await PDFDocument.load(await buildSeatingPdf(input, FONTS))).getPage(1).getSize();
      return width > height;
    };
    expect(await isWide(plan())).toBe(true);
    expect(await isWide(plan([], { width: 14, length: 22 }))).toBe(false);
  });

  it("says how long the walls are, what a square is and whose the special table is", async () => {
    const texts = (await onPlanPage(plan())).map(({ text }) => text);
    for (const expected of ["24 m", "16 m", "1 square = 1 m", "1 · Wedding party", "Taken chair", "Free chair"])
      expect(texts).toContain(expected);
  });

  it("names a door outside the wall it is in", async () => {
    const texts = await onPlanPage(
      plan([feature(1, "entrance", { x: 0.2, y: 9, width: 2, length: 0.4, rotation: 90 })]),
    );
    const [door, table] = ["Entrance", "2"].map((wanted) => texts.find(({ text }) => text === wanted));
    expect(door).toBeDefined();
    expect(door!.x).toBeLessThan(table!.x);
  });

  it("keeps what stands out of the room on the page, and says so", async () => {
    const texts = await onPlanPage(plan([feature(1, "bar", { x: 40, y: 8 })], { width: 14, length: 9 }));
    const bar = texts.find(({ text }) => text === "Bar")!;
    expect(bar.right).toBeLessThan(842);
    expect(texts.map(({ text }) => text)).toContain("Out of the room, outlined in red: 1 table, 1 room item.");
    expect((await onPlanPage(plan())).some(({ text }) => text.startsWith("Out of the room"))).toBe(false);
  });

  it("draws pillars without a name, and lists them with their size", async () => {
    const pillars = plan([
      feature(1, "round_pillar", { width: 0.5, length: 0.5 }),
      feature(2, "square_pillar", { x: 14, width: 0.6, length: 0.6 }),
    ]);
    expect((await onPlanPage(pillars)).filter(({ text }) => text.includes("pillar"))).toEqual([]);
    const list = itemAt(await pageTexts(await buildSeatingPdf(pillars, FONTS)), 2).replace(/\s+/g, " ");
    for (const expected of ["Round pillar", "Ø 0.5 m", "Square pillar", "0.6 × 0.6 m"])
      expect(list).toContain(expected);
  });

  it("cuts a long name on one line and leaves out emoji", async () => {
    const label = `Corner of the grandparents 👰🎉 ${"and friends ".repeat(3)}`.trim();
    const texts = await onPlanPage(plan([feature(1, "other", { label, width: 1.5, length: 0.6 })]));
    expect(texts.filter(({ text }) => /^Corn.*…$|^Cor?…$/.test(text))).toHaveLength(1);
    const wide = await onPlanPage(plan([feature(1, "other", { label: "Nook 👰🎉", width: 5 })]));
    expect(wide.map(({ text }) => text)).toContain("Nook");
  });

  it("lists what to bring and where each thing goes", async () => {
    const pages = await pageTexts(await buildSeatingPdf(plan([feature(1, "dance_floor", { x: 12, y: 9 })]), FONTS));
    const page = itemAt(pages, 2).replace(/\s+/g, " ");
    for (const expected of [
      "2 round tables × 10 · 1 long table × 4 · 24 chairs in all",
      "→ 4 m ↓ 5.5 m",
      "Ø 1.8 m · 10 chairs",
      "Dance floor → 12 m ↓ 9 m",
    ])
      expect(page).toContain(expected);
  });

  it("lists guests by last name, with their children", async () => {
    const last = itemAt((await pageTexts(await buildSeatingPdf(plan(), FONTS))).slice(-1), 0).replace(/\s+/g, " ");
    expect(last.indexOf("Albu, Zoe")).toBeGreaterThan(-1);
    expect(last.indexOf("Dobre, Ana Maria + 2 children")).toBeGreaterThan(last.indexOf("Albu, Zoe"));
  });

  it("ends the name of a table with … where it is cut", async () => {
    const input = plan();
    input.tables[1] = { ...itemAt(input.tables, 1), name: "A table with a very long name by the window" };
    expect(itemAt(await pageTexts(await buildSeatingPdf(input, FONTS)), 0)).toMatch(/Table 2 · A table.*…/);
  });
});
