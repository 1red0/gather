/** The guest list with answers and phones: everyone by name, or whom the page shows, in its order. */
import { afterEach, describe, expect, it } from "vitest";

import { buildGuestAnswersPdf } from "@/features/guests/pdf/guest-answers-pdf";
import { setCurrentLang } from "@/shared/i18n";

import { FONTS, pageTexts, pdfText } from "../support/pdf";
import { aGuest } from "../support/records";

const guests = [
  aGuest({ id: 1, name: "Zoe Albu", rsvp_status: "no" }),
  aGuest({
    id: 2,
    name: "Ana Pop 🍾",
    rsvp_status: "pending",
    phone: "0700 000 001",
    partner_id: 3,
    children_count: 1,
  }),
  aGuest({ id: 3, name: "Dan Pop", rsvp_status: "yes", partner_id: 2, table_id: 9, table_number: 4 }),
];
const about = { weddingName: "Nunta Ilinca și Matei", eventLine: "28 mai 2027", generatedOn: "2027-01-01" };

afterEach(() => setCurrentLang("ro"));

describe("the guest list with answers and phones", () => {
  it("has everyone by name, those who declined too, and says whose wedding it is on every page", async () => {
    setCurrentLang("ro");
    const text = await pdfText(await buildGuestAnswersPdf({ ...about, guests, shown: null }, FONTS));
    const places = ["Ana Pop · +1 copil", "0700 000 001", "Dan Pop", "Zoe Albu"].map((part) => text.indexOf(part));
    expect(places).toEqual([...places].sort((a, b) => a - b));
    expect(places).not.toContain(-1);
    expect(text).toContain("Nunta Ilinca și Matei\n");
    expect(text).toContain("Gather · Răspunsuri și telefoane · Nunta Ilinca și Matei");
  });

  it("has only whom the page shows, in its order", async () => {
    const shown = [guests[2]!, guests[1]!];
    const text = await pdfText(await buildGuestAnswersPdf({ ...about, guests, shown }, FONTS));
    expect(text.indexOf("Dan Pop")).toBeLessThan(text.indexOf("Ana Pop"));
    expect(text).not.toContain("Zoe Albu");
  });

  it("repeats its headings on every page", async () => {
    const many = Array.from({ length: 80 }, (_, index) => aGuest({ id: index + 1, name: `Invitat ${index + 1}` }));
    const pages = await pageTexts(await buildGuestAnswersPdf({ ...about, guests: many, shown: null }, FONTS));
    expect(pages.length).toBeGreaterThan(1);
    for (const page of pages) expect(page).toContain("Telefon");
  });
});
