/**
 * The rules for pairing guests with a plus-one and for editing guests:
 * every combination the API refuses, and the ones it allows.
 */
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import { call as callRoute, signIn, type Routes } from "./helpers";

let routes: Record<string, Routes>;

beforeAll(async () => {
  routes = {
    guests: await import("@/app/api/v1/guests/route"),
    guest: await import("@/app/api/v1/guests/[id]/route"),
    partner: await import("@/app/api/v1/guests/[id]/partner/route"),
    tables: await import("@/app/api/v1/tables/route"),
    table: await import("@/app/api/v1/tables/[id]/route"),
    rsvp: await import("@/app/api/v1/guests/[id]/rsvp/route"),
    history: await import("@/app/api/v1/history/route"),
    undo: await import("@/app/api/v1/history/[id]/undo/route"),
    byName: await import("@/app/api/v1/guests/by-name/[name]/route"),
  } as Record<string, Routes>;
});

beforeEach(signIn);

const call = (route: string, method: keyof Routes, options?: Parameters<typeof callRoute>[2]) =>
  callRoute(routes[route], method, options);

type Guest = Record<string, unknown> & { id: number; partner_id: number | null };

async function add(name: string, extra: Record<string, unknown> = {}): Promise<Guest> {
  const result = await call("guests", "POST", {
    body: { name, guest_type: "friend", guest_side: "bride", menu_type: "standard", ...extra },
  });
  expect(result.status, JSON.stringify(result.body)).toBe(200);
  return result.body;
}

const get = async (id: number): Promise<Guest> => (await call("guest", "GET", { params: { id: String(id) } })).body;
const pair = (id: number, body: Record<string, unknown>) =>
  call("partner", "PATCH", { params: { id: String(id) }, body });
const unpair = (id: number) => call("partner", "DELETE", { params: { id: String(id) } });
const edit = (id: number, body: Record<string, unknown>) =>
  call("guest", "PATCH", { params: { id: String(id) }, body });

async function expectRefused(
  result: { status: number; body: { detail: string } },
  status: number,
  detail: string | RegExp,
) {
  expect(result.status, JSON.stringify(result.body)).toBe(status);
  expect(result.body.detail).toMatch(detail);
}

async function weddingParty() {
  return (await call("tables", "POST", { body: { table_type: "wedding_party" } })).body.id as number;
}

async function couple() {
  const table = await weddingParty();
  const bride = await add("Maria Pop", {
    guest_type: "bride",
    guest_side: "none",
    plus_one: true,
    partner: { name: "Ion Pop", menu_type: "standard" },
  });
  return { table, bride, groom: await get(bride.partner_id as number) };
}

describe("adding guests", () => {
  it("refuses a partner id, or a plus-one without details", async () => {
    await expectRefused(
      await call("guests", "POST", {
        body: {
          name: "Ana Pop",
          guest_type: "friend",
          guest_side: "bride",
          menu_type: "standard",
          plus_one: true,
          partner_id: 5,
        },
      }),
      422,
      "partner_id is assigned automatically",
    );
    await expectRefused(
      await call("guests", "POST", {
        body: { name: "Ana Pop", guest_type: "friend", guest_side: "bride", menu_type: "standard", plus_one: true },
      }),
      422,
      "plus_one must be true exactly when partner details are provided",
    );
    await expectRefused(
      await call("guests", "POST", {
        body: {
          name: "Ana Pop",
          guest_type: "friend",
          guest_side: "bride",
          menu_type: "standard",
          partner: { name: "Dan Pop", menu_type: "standard" },
        },
      }),
      422,
      "plus_one must be true exactly when partner details are provided",
    );
  });

  it("refuses a bride without a groom, and a groom without a bride", async () => {
    await weddingParty();
    for (const guest_type of ["bride", "groom"]) {
      await expectRefused(
        await call("guests", "POST", {
          body: { name: "Maria Pop", guest_type, guest_side: "none", menu_type: "standard" },
        }),
        422,
        "The bride and groom must be created as a pair",
      );
    }
  });

  it("finds nobody for an empty search", async () => {
    await add("Ana Pop");
    expect((await call("byName", "GET", { params: { name: "   " } })).body).toEqual([]);
  });
});

describe("pairing a plus-one", () => {
  it("pairs an existing guest once", async () => {
    const ana = await add("Ana Pop");
    const dan = await add("Dan Pop");
    const paired = await pair(ana.id, { partner_guest_id: dan.id });
    expect(paired.status, JSON.stringify(paired.body)).toBe(200);
    expect(paired.body).toMatchObject({ partner_id: dan.id, plus_one: true });
    await expectRefused(await pair(ana.id, { partner_guest_id: dan.id }), 409, "Guest already has a plus-one");
  });

  it("refuses every pairing that would break a pair", async () => {
    const ana = await add("Ana Pop");
    const dan = await add("Dan Pop");
    const eva = await add("Eva Pop");
    const ion = await add("Ion Pop");

    await expectRefused(await pair(ana.id, { partner_guest_id: ana.id }), 422, "A guest cannot be their own plus-one");
    await expectRefused(
      await pair(ana.id, {}),
      422,
      "Provide either an existing partner guest ID or new partner details",
    );
    await expectRefused(await pair(ana.id, { partner_guest_id: 999999 }), 404, "Plus-one guest not found");

    expect((await pair(ana.id, { partner_guest_id: dan.id })).status).toBe(200);
    await expectRefused(await pair(ana.id, { partner_guest_id: eva.id }), 409, "Guest already has a plus-one");
    await expectRefused(
      await pair(dan.id, { partner_guest_id: eva.id }),
      409,
      "Guest is already another guest's plus-one",
    );
    await expectRefused(await pair(eva.id, { partner_guest_id: dan.id }), 409, "Selected guest is already paired");
    await expectRefused(await pair(eva.id, { partner_guest_id: ana.id }), 409, "Selected guest is already paired");
    expect((await pair(eva.id, { partner_guest_id: ion.id })).status).toBe(200);
  });

  it("keeps the bride and groom only with each other", async () => {
    const { bride, groom } = await couple();
    const ana = await add("Ana Pop");
    // Pairing the couple again changes nothing.
    expect((await pair(bride.id, { partner_guest_id: groom.id })).body).toMatchObject({
      id: bride.id,
      partner_id: groom.id,
    });
    await expectRefused(await pair(ana.id, { partner_guest_id: bride.id }), 409, "Selected guest is already paired");
    await expectRefused(await unpair(bride.id), 409, "The bride and groom must remain paired");
    await expectRefused(await unpair(groom.id), 409, "The bride and groom must remain paired");
  });

  it("seats a godparent's new plus-one at the wedding party table", async () => {
    const table = await weddingParty();
    const godparent = await add("Nașa Pop", { guest_type: "godparent" });
    const result = await pair(godparent.id, { new_partner: { name: "Nașul Pop", menu_type: "standard" } });
    expect(result.status, JSON.stringify(result.body)).toBe(200);
    const partner = await get(result.body.partner_id);
    expect(partner).toMatchObject({ guest_type: "godparent", table_id: table, guest_side: "bride" });
  });

  it("unpairs from either side, and from a guest without a plus-one", async () => {
    const ana = await add("Ana Pop", { plus_one: true, partner: { name: "Dan Pop", menu_type: "standard" } });
    expect((await unpair(ana.partner_id as number)).status).toBe(200);
    expect(await get(ana.id)).toMatchObject({ partner_id: null, plus_one: false });

    const eva = await add("Eva Pop");
    expect((await unpair(eva.id)).status).toBe(200);
    expect(await get(eva.id)).toMatchObject({ plus_one: false });
  });
});

describe("a wedding without a wedding party table", () => {
  const tables = async () => (await call("tables", "GET")).body as Array<Record<string, unknown> & { id: number }>;
  const removeTable = async () =>
    expect((await call("table", "DELETE", { params: { id: String((await tables())[0].id) } })).status).toBe(200);
  const addCouple = () =>
    add("Maria Pop", {
      guest_type: "bride",
      guest_side: "none",
      plus_one: true,
      partner: { name: "Ion Pop", menu_type: "standard" },
    });
  /** Takes back the latest changes, one by one. */
  async function undo(count: number) {
    const entries = (await call("history", "GET")).body as Array<{ id: number }>;
    for (const { id } of entries.slice(0, count)) {
      const result = await call("undo", "POST", { params: { id: String(id) } });
      expect(result.status, JSON.stringify(result.body)).toBe(200);
    }
  }

  it("gets one when the couple is added, and they sit there", async () => {
    const bride = await addCouple();
    const [table, ...others] = await tables();
    expect(others).toEqual([]);
    expect(table).toMatchObject({ table_type: "wedding_party", table_number: 1, capacity: 4, occupied: 2 });
    expect([bride.table_id, (await get(bride.partner_id!)).table_id]).toEqual([table.id, table.id]);
    expect((await call("history", "GET")).body).toMatchObject([
      { summary: "Added guest Maria Pop with plus-one Ion Pop" },
      { summary: "Added table 1" },
    ]);
    await undo(2);
    expect(await tables()).toEqual([]);
  });

  it("gets none for other guests, nor when the couple can't be added", async () => {
    await add("Ana Pop");
    await expectRefused(
      await call("guests", "POST", {
        body: { name: "Maria Pop", guest_type: "bride", guest_side: "none", menu_type: "standard" },
      }),
      422,
      "created as a pair",
    );
    expect(await tables()).toEqual([]);
  });

  it("gets one with room for everyone who sits there, when godparents are added after it was deleted", async () => {
    await addCouple();
    await add("Nașa Pop", {
      guest_type: "godparent",
      plus_one: true,
      partner: { name: "Nașul Pop", menu_type: "standard" },
    });
    await removeTable();
    await add("Nașa Rusu", {
      guest_type: "godparent",
      plus_one: true,
      partner: { name: "Nașul Rusu", menu_type: "standard" },
    });
    expect(await tables()).toMatchObject([{ table_type: "wedding_party", capacity: 6, occupied: 6 }]);
  });

  it("gets one when the couple is edited, as the form sends it: with no table", async () => {
    const bride = await addCouple();
    await removeTable();
    const edited = await edit(bride.id, { name: "Maria Rusu", table_id: null });
    expect(edited.status, JSON.stringify(edited.body)).toBe(200);
    const [table] = await tables();
    expect(table).toMatchObject({ table_type: "wedding_party", occupied: 2 });
    expect(edited.body).toMatchObject({ name: "Maria Rusu", table_id: table.id });
    // Both changes can be taken back, the latest first.
    await undo(2);
    expect(await get(bride.id)).toMatchObject({ name: "Maria Pop", table_id: null });
    expect(await tables()).toEqual([]);
  });

  it("gets one when a guest becomes a godparent, by an edit or by pairing, or a godparent is confirmed", async () => {
    const ana = await add("Ana Pop");
    expect((await edit(ana.id, { guest_type: "godparent", table_id: null })).body).toMatchObject({
      table_id: (await tables())[0].id,
    });

    await removeTable();
    const dan = await add("Dan Pop");
    expect((await pair(dan.id, { partner_guest_id: ana.id })).body).toMatchObject({
      guest_type: "godparent",
      table_id: (await tables())[0].id,
    });
    await undo(2);
    expect(await get(dan.id)).toMatchObject({ guest_type: "friend", table_id: null });
    expect(await get(ana.id)).toMatchObject({ table_id: null });

    expect(
      (await call("rsvp", "PATCH", { params: { id: String(ana.id) }, body: { status: "yes" } })).body,
    ).toMatchObject({ table_id: (await tables())[0].id });
  });
});

describe("editing guests", () => {
  it("refuses empty required fields and unknown tables", async () => {
    const ana = await add("Ana Pop");
    for (const field of ["name", "guest_type", "guest_side", "menu_type"]) {
      await expectRefused(await edit(ana.id, { [field]: null }), 422, "Guest fields cannot be null");
    }
    for (const field of ["attends_church", "attends_city_hall", "children_count"]) {
      await expectRefused(await edit(ana.id, { [field]: null }), 422, new RegExp(`^${field}: `));
    }
    await expectRefused(await edit(ana.id, { table_id: 999999 }), 422, "Selected table does not exist");
    await expectRefused(
      await edit(ana.id, { guest_side: "none" }),
      422,
      "No side is reserved for bride and groom guests",
    );
    await expectRefused(
      await edit(ana.id, { guest_type: "bride", guest_side: "none" }),
      409,
      "Pair the bride and groom before assigning a couple role",
    );
  });

  it("protects the couple's roles", async () => {
    const { bride, groom, table } = await couple();
    await expectRefused(
      await edit(bride.id, { guest_type: "friend" }),
      409,
      "The bride and groom roles cannot be changed after pairing",
    );
    await expectRefused(await edit(bride.id, { guest_side: "groom" }), 422, "Bride and groom guests must have no side");
    await expectRefused(
      await edit(groom.id, { table_id: null }),
      422,
      "Bride, groom, and godparents must use the Wedding Party table",
    );

    const edited = await edit(bride.id, { phone: "0722 123 456", table_id: table, name: "Maria Ionescu" });
    expect(edited.status, JSON.stringify(edited.body)).toBe(200);
    expect(edited.body).toMatchObject({ name: "Maria Ionescu", rsvp_status: "yes", table_id: table });
    expect(await get(groom.id)).toMatchObject({ guest_type: "groom", table_id: table, rsvp_status: "yes" });
  });

  it("refuses pairing guests into a couple role with the wrong partner", async () => {
    await weddingParty();
    const ana = await add("Ana Pop", { plus_one: true, partner: { name: "Dan Pop", menu_type: "standard" } });
    await expectRefused(
      await edit(ana.id, { guest_type: "bride", guest_side: "none" }),
      409,
      "The bride and groom must remain paired with each other",
    );
  });

  it("turns a pair into godparents, who both move to the wedding party table", async () => {
    const table = await weddingParty();
    const ana = await add("Ana Pop", { plus_one: true, partner: { name: "Dan Pop", menu_type: "standard" } });
    const result = await edit(ana.id, { guest_type: "godparent", guest_side: "groom" });
    expect(result.status, JSON.stringify(result.body)).toBe(200);
    expect(await get(ana.partner_id as number)).toMatchObject({
      guest_type: "godparent",
      guest_side: "groom",
      rsvp_status: "yes",
      table_id: table,
    });
  });

  it("moves a plus-one along when their guest changes side or type", async () => {
    const ana = await add("Ana Pop", { plus_one: true, partner: { name: "Dan Pop", menu_type: "standard" } });
    expect((await edit(ana.id, { guest_side: "groom", guest_type: "family" })).status).toBe(200);
    expect(await get(ana.partner_id as number)).toMatchObject({ guest_side: "groom", guest_type: "family" });
  });
});
