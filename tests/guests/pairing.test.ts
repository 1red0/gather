/** The rules for pairing guests with a plus-one. */
import { beforeEach, describe, expect, it } from "vitest";
import { call, ok } from "../support/api";
import { signIn } from "../support/accounts";
import { add, edit, get, pair, expectRefused, couple } from "./pairs";
import { weddingPartyTable } from "../support/guests";

beforeEach(signIn);

const answer = (id: number, status: string) =>
  call("guestRsvp", "PATCH", { params: { id: String(id) }, body: { status } });
const unpair = (id: number) => call("guestPartner", "DELETE", { params: { id: String(id) } });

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
    const table = await weddingPartyTable();
    const godparent = await add("Nașa Pop", { guest_type: "godparent" });
    const result = await pair(godparent.id, { new_partner: { name: "Nașul Pop", menu_type: "standard" } });
    expect(result.status, JSON.stringify(result.body)).toBe(200);
    const partner = await get(result.body.partner_id);
    expect(partner).toMatchObject({ guest_type: "godparent", table_id: table, guest_side: "bride" });
  });

  it("unpairs from either side, and from a guest without a plus-one", async () => {
    const ana = await add("Ana Pop", { plus_one: true, partner: { name: "Dan Pop", menu_type: "standard" } });
    expect((await unpair(ana.partner_id!)).status).toBe(200);
    expect(await get(ana.id)).toMatchObject({ partner_id: null, plus_one: false });

    const eva = await add("Eva Pop");
    expect((await unpair(eva.id)).status).toBe(200);
    expect(await get(eva.id)).toMatchObject({ plus_one: false });
  });
});

describe("what two guests share once they are a pair", () => {
  it("keeps the ceremonies either was invited to, also when the form is saved right after", async () => {
    const mihai = await add("Mihai Pop", { attends_city_hall: true });
    const aurelia = await add("Aurelia Pop", { attends_church: true });
    await pair(mihai.id, { partner_guest_id: aurelia.id });
    await edit(mihai.id, { notes: "Vin cu trenul" });
    for (const { id } of [mihai, aurelia])
      expect(await get(id)).toMatchObject({ attends_church: true, attends_city_hall: true });
  });

  it("keeps a real answer over a missing one, and the table of whoever has one", async () => {
    const table = (await ok("tables", "POST", { body: { capacity: 4 } })).id;
    const bianca = await add("Bianca Pop");
    const razvan = await add("Răzvan Pop", { rsvp_status: "no", table_id: table });
    await pair(bianca.id, { partner_guest_id: razvan.id });
    for (const { id } of [bianca, razvan]) expect(await get(id)).toMatchObject({ rsvp_status: "no", table_id: table });
  });

  it("keeps the answer that was picked, with the ceremonies it came with", async () => {
    const ceremonies = { attends_church: true };
    const bianca = await add("Bianca Pop", ceremonies);
    const razvan = await add("Răzvan Pop", ceremonies);
    await answer(bianca.id, "yes");
    await answer(razvan.id, "no");
    await pair(bianca.id, { partner_guest_id: razvan.id, rsvp_status: "no" });
    for (const { id } of [bianca, razvan])
      expect(await get(id)).toMatchObject({ rsvp_status: "no", church_answer: "no" });
  });

  it("refuses an answer neither of them has any more", async () => {
    const [bianca, razvan] = [await add("Bianca Pop"), await add("Răzvan Pop")];
    await answer(razvan.id, "yes");
    const result = await pair(bianca.id, { partner_guest_id: razvan.id, rsvp_status: "no" });
    await expectRefused(result, 409, "changed in the meantime");
    expect(await get(razvan.id)).toMatchObject({ rsvp_status: "yes" });
  });
});

describe("a godparent who becomes an ordinary guest", () => {
  const godparents = async () => {
    const table = await weddingPartyTable();
    const tudor = await add("Tudor Pop", { plus_one: true, partner: { name: "Roxana Pop", menu_type: "standard" } });
    await answer(tudor.id, "no");
    await edit(tudor.id, { guest_type: "godparent" });
    const both = [tudor.id, tudor.partner_id!];
    for (const id of both) expect(await get(id)).toMatchObject({ rsvp_status: "yes", table_id: table });
    return both as [number, number];
  };

  it("leaves the wedding table with their plus-one, and goes on with the answer given", async () => {
    const both = await godparents();
    expect((await edit(both[0], { guest_type: "family", rsvp_status: "no" })).status).toBe(200);
    for (const id of both)
      expect(await get(id)).toMatchObject({ guest_type: "family", rsvp_status: "no", table_id: null });
  });

  it("has no answer when none is given", async () => {
    const both = await godparents();
    await edit(both[0], { guest_type: "friend" });
    for (const id of both) expect(await get(id)).toMatchObject({ rsvp_status: "pending", rsvp_responded_at: null });
  });

  it("is the only one whose answer is changed here", async () => {
    const ana = await add("Ana Pop");
    await expectRefused(await edit(ana.id, { rsvp_status: "yes" }), 409, "changed in the meantime");
  });
});
