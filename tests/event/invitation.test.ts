/** The invitation RSVP links open with: saved for the wedding, shown to guests, undoable; and lettering that fits any names. */
import { describe, expect, it } from "vitest";

import { coupleLines, fittingNames, handwriting, smoothLine } from "@/shared/appearance/vine-lines";
import { itemAt } from "@/shared/item-at";

import { call, cookieJar } from "../support/api";
import { signIn } from "../support/accounts";

const NOTHING = { design: null, names: null, message: null };

describe("the guests' invitation on the server", () => {
  it("starts empty, is replaced as a whole and can be undone", async () => {
    expect((await call("invitation", "GET")).status).toBe(401);
    await signIn();
    expect((await call("invitation", "GET")).body).toEqual({
      ...NOTHING,
      phone: null,
      suggested_names: null,
      event_date: null,
    });

    const wreath = { design: "wreath", names: "Ana & Mihai", message: "Vă așteptăm!" };
    const first = await call("invitation", "PUT", { body: { ...wreath, names: "  Ana & Mihai " } });
    expect(first.body).toEqual({ ...wreath, change_id: expect.any(Number) });
    expect((await call("invitation", "PUT", { body: wreath })).body.change_id).toBeNull();
    // The event's own form doesn't touch it.
    expect(
      (await call("event", "PUT", { body: { event_date: "2027-09-11", event_time: "17:00", venue_id: null } })).status,
    ).toBe(200);
    expect((await call("invitation", "GET")).body).toMatchObject({ ...wreath, event_date: "2027-09-11" });

    const second = await call("invitation", "PUT", { body: { ...wreath, design: null, message: " " } });
    expect(second.body).toMatchObject({ design: null, names: "Ana & Mihai", message: null });
    expect((await call("undo", "POST", { params: { id: String(second.body.change_id) } })).status).toBe(200);
    expect((await call("invitation", "GET")).body).toMatchObject(wreath);
  });

  it("refuses an unknown drawing, a drawing without names and words that are too long", async () => {
    await signIn();
    for (const body of [
      { ...NOTHING, design: "fireworks", names: "Ana" },
      { ...NOTHING, design: "hearts", names: " " },
      { ...NOTHING, names: "a".repeat(81) },
      { ...NOTHING, message: "a".repeat(161) },
    ]) {
      expect((await call("invitation", "PUT", { body })).status, JSON.stringify(body)).toBe(422);
    }
  });

  it("suggests the couple's names, bride first", async () => {
    await signIn();
    await call("tables", "POST", { body: { table_type: "wedding_party" } });
    const added = await call("guests", "POST", {
      body: {
        name: "Mihai Ene",
        guest_type: "groom",
        guest_side: "none",
        menu_type: "standard",
        plus_one: true,
        partner: { name: "Ana Pop", menu_type: "standard" },
      },
    });
    expect(added.status, JSON.stringify(added.body)).toBe(200);
    expect((await call("invitation", "GET")).body.suggested_names).toBe("Ana Pop & Mihai Ene");
  });

  it("reaches the RSVP link only when a drawing is picked", async () => {
    await signIn();
    const guest = await call("guests", "POST", {
      body: { name: "Ioana Pop", guest_type: "friend", guest_side: "bride", menu_type: "standard" },
    });
    const { token } = (await call("rsvpLink", "POST", { params: { id: String(guest.body.id) } })).body;
    const card = async () => (await call("publicRsvp", "GET", { params: { token } })).body.card;
    await call("invitation", "PUT", { body: { ...NOTHING, names: "Ana & Mihai" } });
    expect(await card()).toBeNull();
    await call("invitation", "PUT", { body: { design: "meadow", names: "Ana & Mihai", message: null } });
    cookieJar.clear();
    expect(await card()).toEqual({ design: "meadow", names: "Ana & Mihai", message: null });
  });
});

describe("lettering on an invitation", () => {
  it("shrinks for long names only", () => {
    const sizeOf = (names: string[], max = 0.11) => fittingNames(names, max, 0.6).size;
    expect(sizeOf(["Ana"])).toBe(0.11);
    expect(sizeOf(["Ana", "& Bogdan Constantinescu"])).toBeLessThan(0.08);
    expect(sizeOf(["BOGDAN CONSTANTINESCU"], 1)).toBeLessThan(sizeOf(["Bogdan Constantinescu"], 1));
  });

  it("breaks a long name after a space or a hyphen before it gets too small to read", () => {
    expect(fittingNames(["Ana", "& Bogdan Constantinescu"], 0.11, 0.6).lines).toEqual([
      "Ana",
      "& Bogdan Constantinescu",
    ]);
    const { size, lines } = fittingNames(["Ana", "& Ana-Maria-Ștefania Exemplescu-Fictivescu"], 0.11, 0.6);
    expect(lines).toEqual(["Ana", "& Ana-Maria-Ștefania ", "Exemplescu-Fictivescu"]);
    expect(size).toBeGreaterThanOrEqual(0.05);
    // Only the long one is broken.
    const pair = ["Alexandra-Maria Constantinescu", "& Mihai Popescu"];
    expect(fittingNames(pair, 0.067, 0.62).lines).toEqual(["Alexandra-Maria ", "Constantinescu", "& Mihai Popescu"]);
    // Nowhere to break: smaller, but whole.
    expect(fittingNames(["A".repeat(40)], 0.11, 0.5).lines).toEqual(["A".repeat(40)]);
  });

  it("stacks two names, and leaves anything else whole", () => {
    expect(coupleLines("Roxana & Andrei")).toEqual(["Roxana", "&", "Andrei"]);
    expect(coupleLines("Ana Maria și Mihai")).toEqual(["Ana Maria", "și", "Mihai"]);
    expect(coupleLines("Silvia")).toBeNull();
    expect(coupleLines("Ana & Mihai & Co")).toBeNull();
  });

  it("keeps every word of a handwritten note, smaller when there are more", () => {
    const words = "Ne căsătorim în curtea bunicilor și ne-ar plăcea tare mult să fiți cu noi. ".repeat(2).trim();
    const short = handwriting(["Dragă Ana,"], 0.72, 0.6, 0.09);
    const long = handwriting(["Dragă Ana,", words], 0.72, 0.6, 0.09);
    expect(short).toEqual({ size: 0.09, paragraphs: [["Dragă Ana,"]] });
    expect(long.size).toBeLessThan(0.09);
    expect(itemAt(long.paragraphs, 1).join(" ")).toBe(words);
    // A word wider than the card can't make it search for ever.
    expect(handwriting(["a".repeat(160)], 0.72, 0.6, 0.09).paragraphs).toEqual([["a".repeat(160)]]);
  });

  it("knows where a leaf goes on a curve", () => {
    const line = smoothLine([
      [0, 100],
      [0, 50],
      [0, 0],
    ]);
    expect(line.d).toMatch(/^M0,100C/);
    expect(line.at(0)).toMatchObject({ x: 0, y: 100, angle: 0 });
    expect(line.at(0.5).y).toBeCloseTo(50);
    expect(line.at(1).y).toBeCloseTo(0);
  });
});
