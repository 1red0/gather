/** The invitation RSVP links open with: saved for the wedding, shown to guests, undoable; and lettering that fits any names. */
import { describe, expect, it } from "vitest";

import { coupleLines, fittingSize, handwriting, smoothLine } from "@/shared/appearance/vine-lines";

import { call, cookieJar, signIn, type Routes } from "./helpers";

const routes = async () => ({
  invitation: (await import("@/app/api/v1/invitation/route")) as Routes,
  event: (await import("@/app/api/v1/event/route")) as Routes,
  undo: (await import("@/app/api/v1/history/[id]/undo/route")) as Routes,
  tables: (await import("@/app/api/v1/tables/route")) as Routes,
  guests: (await import("@/app/api/v1/guests/route")) as Routes,
  rsvpLink: (await import("@/app/api/v1/guests/[id]/rsvp-link/route")) as Routes,
  rsvp: (await import("@/app/api/rsvp/[token]/route")) as Routes,
});
const NOTHING = { design: null, names: null, message: null };

describe("the guests' invitation on the server", () => {
  it("starts empty, is replaced as a whole and can be undone", async () => {
    const api = await routes();
    expect((await call(api.invitation, "GET")).status).toBe(401);
    await signIn();
    expect((await call(api.invitation, "GET")).body).toEqual({ ...NOTHING, suggested_names: null, event_date: null });

    const wreath = { design: "wreath", names: "Ana & Mihai", message: "Vă așteptăm!" };
    const first = await call(api.invitation, "PUT", { body: { ...wreath, names: "  Ana & Mihai " } });
    expect(first.body).toEqual({ ...wreath, change_id: expect.any(Number) });
    expect((await call(api.invitation, "PUT", { body: wreath })).body.change_id).toBeNull();
    // The event's own form doesn't touch it.
    expect(
      (await call(api.event, "PUT", { body: { event_date: "2027-09-11", event_time: "17:00", venue_id: null } }))
        .status,
    ).toBe(200);
    expect((await call(api.invitation, "GET")).body).toMatchObject({ ...wreath, event_date: "2027-09-11" });

    const second = await call(api.invitation, "PUT", { body: { ...wreath, design: null, message: " " } });
    expect(second.body).toMatchObject({ design: null, names: "Ana & Mihai", message: null });
    expect((await call(api.undo, "POST", { params: { id: String(second.body.change_id) } })).status).toBe(200);
    expect((await call(api.invitation, "GET")).body).toMatchObject(wreath);
  });

  it("refuses an unknown drawing, a drawing without names and words that are too long", async () => {
    const api = await routes();
    await signIn();
    for (const body of [
      { ...NOTHING, design: "fireworks", names: "Ana" },
      { ...NOTHING, design: "hearts", names: " " },
      { ...NOTHING, names: "a".repeat(61) },
      { ...NOTHING, message: "a".repeat(161) },
    ]) {
      expect((await call(api.invitation, "PUT", { body })).status, JSON.stringify(body)).toBe(422);
    }
  });

  it("suggests the couple's names, bride first", async () => {
    const api = await routes();
    await signIn();
    await call(api.tables, "POST", { body: { table_type: "wedding_party" } });
    const added = await call(api.guests, "POST", {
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
    expect((await call(api.invitation, "GET")).body.suggested_names).toBe("Ana Pop & Mihai Ene");
  });

  it("reaches the RSVP link only when a drawing is picked", async () => {
    const api = await routes();
    await signIn();
    const guest = await call(api.guests, "POST", {
      body: { name: "Ioana Pop", guest_type: "friend", guest_side: "bride", menu_type: "standard" },
    });
    const { token } = (await call(api.rsvpLink, "POST", { params: { id: String(guest.body.id) } })).body;
    const card = async () => (await call(api.rsvp, "GET", { params: { token } })).body.card;
    await call(api.invitation, "PUT", { body: { ...NOTHING, names: "Ana & Mihai" } });
    expect(await card()).toBeNull();
    await call(api.invitation, "PUT", { body: { design: "meadow", names: "Ana & Mihai", message: null } });
    cookieJar.clear();
    expect(await card()).toEqual({ design: "meadow", names: "Ana & Mihai", message: null });
  });
});

describe("lettering on an invitation", () => {
  it("shrinks for long names only", () => {
    expect(fittingSize(["Ana"], 0.11, 0.9)).toBe(0.11);
    const long = fittingSize(["Ana", "& Bogdan-Mihai Constantinescu"], 0.11, 0.6);
    expect(long).toBeLessThan(0.06);
    expect(fittingSize(["BOGDAN CONSTANTINESCU"], 1, 0.6)).toBeLessThan(fittingSize(["Bogdan Constantinescu"], 1, 0.6));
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
    expect(long.paragraphs[1].join(" ")).toBe(words);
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
