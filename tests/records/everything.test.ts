/** A copy of the whole plan: its spreadsheets, and the receipts in folders named after what they are for. */
import { unzipSync } from "fflate";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { downloadEverything } from "@/features/records/model/everything";
import { filePlaces } from "@/features/records/model/file-places";
import { listCsv, paymentsCsv, suppliersCsv } from "@/features/records/model/plan-sheets";
import type { Attachment } from "@/shared/domain/attachments";
import { setCurrentLang } from "@/shared/i18n";
import { itemAt } from "@/shared/item-at";

import { aDecoration, anOtherExpense, aPlanner, aTask, aVenue } from "../support/records";

const PLAN = aPlanner({
  venues: [
    aVenue({
      id: 3,
      name: "Casa / Lac",
      address: "Str. Florilor 2",
      contact_phone: "0722123456",
      fees: [{ name: "Slujba", amount: 300 }],
      price_menu_standard: 250,
      payments: [{ id: 8, paid_on: "2026-12-01", amount: 500, currency: "EUR", rate: 5.1, note: "avans" }],
      planned_payments: [{ due_on: "2027-05-01", amount: 900, note: "restul" }],
      notes: "Terasa e; frumoasă",
    }),
  ],
  decorations: [aDecoration({ id: 1, name: "", decoration_type: "candles", quantity: 4, price: 12.5 })],
  "other-expenses": [anOtherExpense({ id: 3, name: "Verighete", description: "Aur alb", category: "rings" })],
  tasks: [aTask({ title: "Sună la fotograf", done: true, due_date: "2027-01-05", notes: "După 18" })],
});
const aFile = (fields: Partial<Attachment>): Attachment => ({
  id: 1,
  item_table: "venues",
  item_id: 3,
  payment_id: null,
  file_name: "bon.pdf",
  content_type: "application/pdf",
  size: 3,
  created_at: 0,
  ...fields,
});
const FILES = [
  aFile({ id: 1 }),
  aFile({ id: 2, payment_id: 8 }),
  aFile({ id: 3, file_name: "BON.pdf" }),
  aFile({ id: 4, item_table: "other_expenses", file_name: "../inel.jpg" }),
  aFile({ id: 5, item_id: 99 }),
];
const lines = (csv: string) => csv.replace("\uFEFF", "").trim().split("\r\n");

beforeEach(() => setCurrentLang("ro"));
afterEach(() => vi.unstubAllGlobals());

describe("the spreadsheets", () => {
  it("have every supplier with who to call, and what has no column of its own in the last one", () => {
    const [heading, venue, candles, rings] = lines(suppliersCsv(PLAN, true));
    expect(heading).toMatch(/^Listă;Nume;.*;Preț;Moneda;.*;Alte detalii$/);
    expect(venue).toContain("Casa / Lac");
    expect(venue).toContain("0722 123 456");
    expect(venue).toContain('"Terasa e; frumoasă"');
    expect(venue).toContain("Str. Florilor 2");
    expect(venue).toContain("Slujba 300");
    expect(candles).toContain(";12,5;");
    expect(rings).toContain("Aur alb");
  });

  it("say nothing about money to who may not see it", () => {
    const [heading, venue] = lines(suppliersCsv(PLAN, false));
    expect(heading).not.toMatch(/Preț|Moneda/);
    expect(venue).not.toMatch(/Slujba|250/);
    expect(venue).toContain("Str. Florilor 2");
  });

  it("have a row for each payment, made or planned", () => {
    expect(lines(paymentsCsv(PLAN)).slice(1)).toEqual([
      expect.stringMatching(/;Casa \/ Lac;Plătit;2026-12-01;500;EUR;5,1;avans$/),
      expect.stringMatching(/;Casa \/ Lac;De plătit;2027-05-01;900;RON;;restul$/),
    ]);
  });

  it("have a list as its form shows it", () => {
    expect(lines(listCsv("tasks", PLAN.tasks))[1]).toBe("Sună la fotograf;2027-01-05;;;Da;După 18");
  });
});

it("puts each file under what it is for, and never two in one place", () => {
  expect(filePlaces(FILES, PLAN, "Fișiere").map(([, path]) => path)).toEqual([
    "Fișiere/Casa Lac/bon.pdf",
    "Fișiere/Casa Lac/2026-12-01 bon.pdf",
    "Fișiere/Casa Lac/BON (2).pdf",
    "Fișiere/Verighete/inel.jpg",
    "Fișiere/bon.pdf",
  ]);
});

describe("the ZIP", () => {
  const share = vi.fn<(data: { files: File[] }) => Promise<void>>(async () => {});
  const asked: Array<[path: string, wedding: string | undefined]> = [];

  /** An API for wedding 7, in which file 2 is gone from the store. */
  function serve(access: { receipts: string; budget: string }, fileStatus = 404) {
    const answers: Record<string, unknown> = {
      "/api/auth/me": access,
      "/api/v1/overview": PLAN,
      "/api/v1/day-moments": [{ id: 1, time: "21:00", title: "Primul dans" }],
      "/api/v1/event": { event_date: "2027-06-12" },
      "/api/v1/attachments": FILES,
    };
    vi.stubGlobal("fetch", async (address: string, init: { headers: Record<string, string> }) => {
      const path = address.replace(/\?.*/, "");
      asked.push([path, init.headers["X-Wedding"]]);
      if (path.endsWith("/2/content")) return new Response("{}", { status: fileStatus });
      return path in answers ? Response.json(answers[path]) : new Response(`from ${path}`);
    });
  }

  beforeEach(() => {
    share.mockClear();
    asked.length = 0;
    vi.stubGlobal("window", new EventTarget());
    vi.stubGlobal("document", { cookie: "" });
    vi.stubGlobal("navigator", { userAgent: "iPhone", maxTouchPoints: 5, standalone: true, share });
  });
  const saved = () => itemAt(itemAt(share.mock.calls, 0)[0].files, 0);
  const inside = async () => Object.keys(unzipSync(new Uint8Array(await saved().arrayBuffer())));

  it("holds the lists and the files of the wedding asked for, and says which it lacks", async () => {
    serve({ receipts: "see", budget: "see" });
    const progress = vi.fn();
    expect(await downloadEverything({ id: 7, name: "Ana & Dan" }, progress)).toEqual(["bon.pdf"]);
    expect(new Set(asked.map(([, wedding]) => wedding))).toEqual(new Set(["7"]));
    expect(progress).toHaveBeenLastCalledWith({ done: 4, total: 5 });
    expect(saved().name).toBe("planul-nuntii-ana-dan-12-iunie-2027.zip");
    expect(await inside()).toEqual([
      "Invitați.csv",
      "Așezarea la mese.csv",
      "Copii.csv",
      "Mese.csv",
      "Furnizori.csv",
      "Plăți.csv",
      "De făcut.csv",
      "Planul zilei.csv",
      "Fișiere/Casa Lac/bon.pdf",
      "Fișiere/Casa Lac/BON (2).pdf",
      "Fișiere/Verighete/inel.jpg",
      "Fișiere/bon.pdf",
    ]);
  });

  it("leaves out what this person may not see", async () => {
    serve({ receipts: "none", budget: "none" });
    expect(await downloadEverything({ id: 7, name: "Ana & Dan" }, vi.fn())).toEqual([]);
    expect(asked.map(([path]) => path)).not.toContain("/api/v1/attachments");
    expect(await inside()).not.toContain("Plăți.csv");
  });

  it("isn't handed over with holes when the server fails", async () => {
    serve({ receipts: "see", budget: "see" }, 500);
    await expect(downloadEverything({ id: 7, name: "Ana & Dan" }, vi.fn())).rejects.toMatchObject({ status: 500 });
    expect(share).not.toHaveBeenCalled();
  });
});
