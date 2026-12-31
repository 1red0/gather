/** The CSV files of the guests and the seating plan. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { call, cookieJar } from "../support/api";
import { signIn } from "../support/accounts";
import { addGuest } from "../support/guests";

beforeEach(signIn);

describe("exports", () => {
  it("downloads the guest list and seating plan as CSV, with formulas defused", async () => {
    const table = await call("tables", "POST", { body: { table_type: "guests", name: "Roses" } });
    await addGuest({ name: '=HYPERLINK("x")', table_id: table.body.id, gift_amount: 200 });
    await addGuest({ name: "Șerban, Jr.", rsvp_status: "yes", table_id: table.body.id });

    const guests = await call("exportGuests", "GET");
    expect(guests.status).toBe(200);
    const lines = (guests.body as string)
      .replace(/^\uFEFF/, "")
      .trim()
      .split("\r\n");
    expect(lines[0]).toBe(
      "Name,Type,Side,RSVP,Menu,Table,Church,City Hall,Plus-one / partner,Children,Children's menus,Phone,Gift (RON),Allergies or diet,Notes,Guest's message",
    );
    expect(lines).toContain(
      `"'=HYPERLINK(""x"")",friend,bride,Awaiting reply,standard,1 · Roses,,,,,,,200,,,`.replace(
        "1 · Roses",
        `${table.body.table_number} · Roses`,
      ),
    );
    expect(lines).toContain(`"Șerban, Jr.",friend,bride,Yes,standard,${table.body.table_number} · Roses,,,,,,,,,,`);

    // The gift follows the currency chosen in the app (at the last known rate: nothing is fetched).
    const { getDb } = await import("@/server/db");
    await (
      await getDb()
    )
      .insertInto("exchange_rates")
      .values({ date: new Date(Date.now() - 4 * 86_400_000).toISOString().slice(0, 10), rate: 5 })
      .execute();
    vi.stubGlobal("fetch", async () => Promise.reject(new Error("offline")));
    const inEuros = ((await call("exportGuests", "GET", { query: "currency=EUR" })).body as string).split("\r\n");
    vi.unstubAllGlobals();
    expect(inEuros[0]).toContain("Gift (EUR)");
    expect(inEuros.find((line) => line.includes("HYPERLINK"))).toContain(",40,,");
    expect((await call("exportGuests", "GET", { query: "currency=USD" })).status).toBe(422);

    const seating = await call("exportSeating", "GET");
    expect((seating.body as string).split("\r\n")).toHaveLength(4); // header, 2 guests, final newline

    cookieJar.clear();
    expect((await call("exportGuests", "GET")).status).toBe(401);
  });

  it("writes the files the way a Romanian spreadsheet reads them", async () => {
    await addGuest({
      name: "Zoe",
      guest_type: "family",
      phone: "0722-496 179",
      gift_amount: 12.5,
      notes: "Vine\ntârziu; sigur",
    });
    await addGuest({ name: "Ștefan", phone: "+40722496179", rsvp_status: "yes" });
    await addGuest({ name: "Sorin" });

    const list = (await call("exportGuests", "GET", { query: "lang=ro" })).body as string;
    const [header, ...rows] = list
      .replace(/^\uFEFF/, "")
      .trim()
      .split("\r\n");
    expect(header).toBe(
      "Nume;Tip;Din partea cui;Răspuns;Meniu;Masă;Biserică;Primărie;Însoțitor / partener;Copii;Meniuri copii;Telefon;Dar de nuntă (RON);Alergii sau dietă;Note;Mesajul invitatului",
    );
    // Ș comes after S, before Z.
    expect(rows.map((row) => row.split(";")[0])).toEqual(["Sorin", "Ștefan", "Zoe"]);
    expect(rows[1]).toContain(";Vin;Standard;");
    // Phones keep their zero and get no apostrophe; the note stays in its row.
    expect(rows[1]).toContain(";+40 722 496 179;");
    expect(rows[2]).toContain(';0722 496 179;12,5;;"Vine târziu; sigur";');
    expect((await call("exportSeating", "GET", { query: "lang=de" })).status).toBe(422);
  });
});
