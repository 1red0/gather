/**
 * Guests can leave the couple a message with their RSVP answer, whether
 * they come or not. Only the guest writes it; the couple reads it.
 */
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import { call as callRoute, signIn, type Routes } from "./helpers";

let routes: Record<string, Routes>;

beforeAll(async () => {
  routes = {
    guests: await import("@/app/api/v1/guests/route"),
    guest: await import("@/app/api/v1/guests/[id]/route"),
    rsvp: await import("@/app/api/v1/guests/[id]/rsvp/route"),
    rsvpLink: await import("@/app/api/v1/guests/[id]/rsvp-link/route"),
    publicRsvp: await import("@/app/api/rsvp/[token]/route"),
    history: await import("@/app/api/v1/history/route"),
    undo: await import("@/app/api/v1/history/[id]/undo/route"),
    exportGuests: await import("@/app/api/v1/export/guests/route"),
  } as Record<string, Routes>;
});

beforeEach(signIn);

const call = (route: string, method: keyof Routes, options?: Parameters<typeof callRoute>[2]) =>
  callRoute(routes[route], method, options);

type Rec = Record<string, unknown> & { id: number };

async function addGuest(body: Record<string, unknown>): Promise<Rec> {
  const result = await call("guests", "POST", {
    body: { guest_side: "bride", guest_type: "friend", menu_type: "standard", ...body },
  });
  expect(result.status, JSON.stringify(result.body)).toBe(200);
  return result.body;
}

const getGuest = async (id: number) => (await call("guest", "GET", { params: { id: String(id) } })).body as Rec;
const linkFor = async (id: number) =>
  ((await call("rsvpLink", "POST", { params: { id: String(id) } })).body as { token: string }).token;
const open = async (token: string) => (await call("publicRsvp", "GET", { params: { token } })).body as Rec;
const answer = (token: string, body: Record<string, unknown>) =>
  call("publicRsvp", "POST", { params: { token }, body: { menus: {}, children_menus: [], ...body } });
const lastSummary = async () =>
  ((await call("history", "GET", { query: "limit=1" })).body as Array<{ id: number; summary: string }>)[0];

describe("RSVP message", () => {
  it("is saved with a yes, shown back on the link, and readable by the couple", async () => {
    const ana = await addGuest({ name: "Ana Pop" });
    const token = await linkFor(ana.id);
    expect(await open(token)).toMatchObject({ message: null });

    const result = await answer(token, {
      status: "yes",
      plus_one: null,
      message: "  Abia așteptăm!\nVenim cu drag.  ",
    });
    expect(result.status, JSON.stringify(result.body)).toBe(200);
    expect(result.body).toMatchObject({ message: "Abia așteptăm!\nVenim cu drag." });
    expect(await open(token)).toMatchObject({ message: "Abia așteptăm!\nVenim cu drag." });
    expect(await getGuest(ana.id)).toMatchObject({ rsvp_message: "Abia așteptăm!\nVenim cu drag." });
    expect((await lastSummary()).summary).toBe("Ana Pop replied through their RSVP link: will attend; left a message");

    const csv = ((await call("exportGuests", "GET")).body as string).replace(/^\uFEFF/, "");
    expect(csv.split("\r\n")[0]).toContain("Guest's message");
    expect(csv).toContain("Abia așteptăm!");
  });

  it("is saved with a no too, kept when left out, and removed when emptied", async () => {
    const dan = await addGuest({ name: "Dan Ion" });
    const token = await linkFor(dan.id);
    await answer(token, { status: "no", plus_one: null, message: "Ne pare rău, suntem plecați." });
    expect(await getGuest(dan.id)).toMatchObject({ rsvp_status: "no", rsvp_message: "Ne pare rău, suntem plecați." });

    await answer(token, { status: "no", plus_one: null });
    expect(await getGuest(dan.id)).toMatchObject({ rsvp_message: "Ne pare rău, suntem plecați." });

    await answer(token, { status: "no", plus_one: null, message: "  " });
    expect(await getGuest(dan.id)).toMatchObject({ rsvp_message: null });
    expect((await lastSummary()).summary).toBe(
      "Dan Ion replied through their RSVP link: can't attend; removed their message",
    );
  });

  it("is limited in length and can't be written by the couple", async () => {
    const ana = await addGuest({ name: "Ana Pop" });
    const token = await linkFor(ana.id);
    expect((await answer(token, { status: "yes", plus_one: null, message: "x".repeat(1001) })).status).toBe(422);

    await answer(token, { status: "yes", plus_one: null, message: "Salut" });
    expect(
      (await call("guest", "PATCH", { params: { id: String(ana.id) }, body: { rsvp_message: "edited" } })).status,
    ).toBe(422);
    // Editing other fields keeps the guest's message.
    await call("guest", "PATCH", { params: { id: String(ana.id) }, body: { name: "Ana Popescu" } });
    expect(await getGuest(ana.id)).toMatchObject({ rsvp_message: "Salut" });
  });

  it("is restored by undo", async () => {
    const ana = await addGuest({ name: "Ana Pop" });
    const token = await linkFor(ana.id);
    await answer(token, { status: "yes", plus_one: null, message: "Prima" });
    await answer(token, { status: "yes", plus_one: null, message: "A doua" });
    const entry = await lastSummary();
    expect((await call("undo", "POST", { params: { id: String(entry.id) } })).status).toBe(200);
    expect(await getGuest(ana.id)).toMatchObject({ rsvp_message: "Prima" });
  });

  it("is removed when the couple changes the answer by hand, and the guest can leave a new one", async () => {
    const ana = await addGuest({
      name: "Ana Pop",
      plus_one: true,
      partner: { name: "Dan Pop", menu_type: "standard" },
    });
    const token = await linkFor(ana.id);
    await answer(token, { status: "yes", message: "Venim amândoi" });
    expect(await getGuest(ana.id)).toMatchObject({ rsvp_message: "Venim amândoi" });

    // Setting the same answer keeps it.
    await call("rsvp", "PATCH", { params: { id: String(ana.id) }, body: { status: "yes" } });
    expect(await getGuest(ana.id)).toMatchObject({ rsvp_message: "Venim amândoi" });

    // Changing it (from either guest of the pair) removes it.
    const all = (await call("guests", "GET", { query: "limit=100" })).body as Rec[];
    const dan = all.find((guest) => guest.name === "Dan Pop")!.id;
    expect(dan).not.toBe(ana.id);
    const result = await call("rsvp", "PATCH", { params: { id: String(dan) }, body: { status: "no" } });
    expect(result.status, JSON.stringify(result.body)).toBe(200);
    expect(await getGuest(ana.id)).toMatchObject({ rsvp_status: "no", rsvp_message: null });
    expect(await open(token)).toMatchObject({ message: null });

    // Undo brings it back.
    const entry = await lastSummary();
    expect((await call("undo", "POST", { params: { id: String(entry.id) } })).status).toBe(200);
    expect(await getGuest(ana.id)).toMatchObject({ rsvp_status: "yes", rsvp_message: "Venim amândoi" });

    await call("rsvp", "PATCH", { params: { id: String(ana.id) }, body: { status: "pending" } });
    expect(await getGuest(ana.id)).toMatchObject({ rsvp_message: null });
    await answer(token, { status: "yes", message: "Mesaj nou" });
    expect(await getGuest(ana.id)).toMatchObject({ rsvp_message: "Mesaj nou" });
  });
});
