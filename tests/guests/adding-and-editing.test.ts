/** The rules for adding and editing guests: what the API refuses, and what it allows. */
import { beforeEach, describe, expect, it } from "vitest";
import { call } from "../support/api";
import { signIn } from "../support/accounts";
import { add, get, edit, expectRefused, couple } from "./pairs";
import { weddingPartyTable } from "../support/guests";

beforeEach(signIn);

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
    await weddingPartyTable();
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
    expect((await call("guestsByName", "GET", { params: { name: "   " } })).body).toEqual([]);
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
    await weddingPartyTable();
    const ana = await add("Ana Pop", { plus_one: true, partner: { name: "Dan Pop", menu_type: "standard" } });
    await expectRefused(
      await edit(ana.id, { guest_type: "bride", guest_side: "none" }),
      409,
      "The bride and groom must remain paired with each other",
    );
  });

  it("turns a pair into godparents, who both move to the wedding party table", async () => {
    const table = await weddingPartyTable();
    const ana = await add("Ana Pop", { plus_one: true, partner: { name: "Dan Pop", menu_type: "standard" } });
    const result = await edit(ana.id, { guest_type: "godparent", guest_side: "groom" });
    expect(result.status, JSON.stringify(result.body)).toBe(200);
    expect(await get(ana.partner_id!)).toMatchObject({
      guest_type: "godparent",
      guest_side: "groom",
      rsvp_status: "yes",
      table_id: table,
    });
  });

  it("moves a plus-one along when their guest changes side or type", async () => {
    const ana = await add("Ana Pop", { plus_one: true, partner: { name: "Dan Pop", menu_type: "standard" } });
    expect((await edit(ana.id, { guest_side: "groom", guest_type: "family" })).status).toBe(200);
    expect(await get(ana.partner_id!)).toMatchObject({ guest_side: "groom", guest_type: "family" });
  });
});
