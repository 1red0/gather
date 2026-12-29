/**
 * The guest list PDF: the groom, the bride and the godparents first, then
 * everyone else from A to Z in the same list, with their table; guests who
 * declined are left out and a long list runs over whole.
 */
import fs from "node:fs";
import path from "node:path";

import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { afterEach, describe, expect, it } from "vitest";

import type { ApiRecord } from "@/lib/client/api";
import { buildGuestList, buildGuestListPdf } from "@/lib/client/guest-list-pdf";
import { setCurrentLang } from "@/lib/i18n";

const font = (name: string) => fs.readFileSync(path.resolve(import.meta.dirname, "../public/fonts", name));
const fonts = { regular: font("DejaVuSans.ttf"), bold: font("DejaVuSans-Bold.ttf") };

const guest = (id: number, name: string, fields: Partial<ApiRecord> = {}): ApiRecord =>
  ({
    id,
    name,
    rsvp_status: "yes",
    guest_type: "friend",
    table_id: null,
    partner_id: null,
    children_count: 0,
    ...fields,
  }) as ApiRecord;

const wedding = () => [
  guest(1, "Zoe Albu"),
  guest(2, "Ana Mireasa", { guest_type: "bride", table_id: 7, table_number: 1, partner_id: 3 }),
  guest(3, "Vlad Mire", { guest_type: "groom", table_id: 7, table_number: 1, partner_id: 2 }),
  guest(4, "Sorin Naș", { guest_type: "godparent", table_id: 7, table_number: 1 }),
  guest(5, "Carmen Nașă", { guest_type: "godparent", table_id: 7, table_number: 1 }),
  guest(6, "Ștefan Rusu", { table_id: 9, table_number: 4, partner_id: 8, children_count: 2 }),
  guest(7, "Radu Refuz", { rsvp_status: "no" }),
  guest(8, "Teodora Rusu", { rsvp_status: "pending" }),
  guest(9, "Sanda Popa", { rsvp_status: "no", attends_church: true, church_answer: "yes" }),
  guest(10, "Barbu Ene"),
];

async function pages(bytes: Uint8Array) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: false });
  const pdf = await task.promise;
  const result: Array<Array<{ text: string; x: number; y: number; right: number }>> = [];
  for (let number = 1; number <= pdf.numPages; number++) {
    const { items } = await (await pdf.getPage(number)).getTextContent();
    result.push(
      items.flatMap((item) =>
        "str" in item && item.str.trim()
          ? [{ text: item.str, x: item.transform[4], y: item.transform[5], right: item.transform[4] + item.width }]
          : [],
      ),
    );
  }
  await task.destroy();
  return result;
}

afterEach(() => setCurrentLang("ro"));

describe("guest list PDF", () => {
  it("lists the groom, the bride and the godparents, then the others from A to Z", () => {
    setCurrentLang("ro");
    const { weddingParty, others } = buildGuestList(wedding());
    expect(weddingParty.map(({ name, note }) => [name, note])).toEqual([
      ["Vlad Mire", "Mire"],
      ["Ana Mireasa", "Mireasă"],
      ["Carmen Nașă", null],
      ["Sorin Naș", null],
    ]);
    // Ș after S, as in the Romanian alphabet; no one who declined, but whoever comes to a ceremony only.
    expect(others.map(({ name }) => name)).toEqual([
      "Barbu Ene",
      "Sanda Popa",
      "Ștefan Rusu",
      "Teodora Rusu",
      "Zoe Albu",
    ]);
  });

  it("gives everyone their table, plus-ones their guest's, and says who brings children", () => {
    setCurrentLang("en");
    const { others } = buildGuestList(wedding());
    expect(others.find(({ name }) => name === "Ștefan Rusu")).toEqual({
      name: "Ștefan Rusu",
      note: "+2 children",
      table: 4,
    });
    expect(others.find(({ name }) => name === "Teodora Rusu")).toEqual({ name: "Teodora Rusu", note: null, table: 4 });
    expect(others.find(({ name }) => name === "Zoe Albu")?.table).toBeNull();
  });

  it("puts both parts on the same page, under one title", async () => {
    setCurrentLang("ro");
    const [page, ...more] = await pages(
      await buildGuestListPdf(
        { guests: wedding(), eventLine: "sâmbătă, 12 septembrie 2027", generatedOn: "2026-12-28" },
        fonts,
      ),
    );
    expect(more).toHaveLength(0);
    const y = (text: string) => page.find((item) => item.text === text)!.y;
    const order = [
      "Lista de invitați",
      "Sâmbătă, 12 septembrie 2027",
      "Mirii și nașii",
      "Vlad Mire",
      "Invitații de la A la Z",
      "Barbu Ene",
    ].map(y);
    expect(order).toEqual([...order].sort((a, b) => b - a));
    expect(page.map(({ text }) => text)).toContain("9 adulți · 2 copii · 1 invitat nu a răspuns încă");
  });

  it("runs a long list over to more pages, each name once, inside the page", async () => {
    setCurrentLang("en");
    const many = Array.from({ length: 200 }, (_, index) =>
      guest(
        100 + index,
        `Guest${index + 1}. ${index % 9 ? "Popescu" : "Alexandrina-Constantina Popescu-Constantinescu de la Mare"}`,
        { table_id: 5, table_number: 12, children_count: index % 4 },
      ),
    );
    const result = await pages(
      await buildGuestListPdf({ guests: [...wedding(), ...many], generatedOn: "2026-12-28" }, fonts),
    );
    expect(result.length).toBeGreaterThan(1);
    const items = result.flat();
    for (let number = 1; number <= 200; number++)
      expect(items.filter(({ text }) => text.startsWith(`Guest${number}.`))).toHaveLength(1);
    // A4 is 595 points wide with a margin of 42; the footer starts at 56.
    for (const { text, right, y } of items) {
      expect(right, text).toBeLessThanOrEqual(554);
      if (text.startsWith("Guest") && /^Guest\d/.test(text)) expect(y).toBeGreaterThan(70);
    }
  });

  it("is a PDF even without guests", async () => {
    setCurrentLang("en");
    const [page] = await pages(await buildGuestListPdf({ guests: [], generatedOn: "2026-12-28" }, fonts));
    expect(page.map(({ text }) => text)).toContain("No guests yet");
  });
});
