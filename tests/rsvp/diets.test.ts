/** Allergies and diets: written by the couple or by the guest on their link, and given to the restaurant. */
import { beforeEach, describe, expect, it } from "vitest";

import { signIn } from "../support/accounts";
import { call, ok } from "../support/api";
import { addGuest, getGuest, linkFor, openLink, patchGuest } from "../support/guests";
import { lastChange } from "../support/history";

beforeEach(signIn);
const answer = (token: string, body: Record<string, unknown>) =>
  call("publicRsvp", "POST", { params: { token }, body: { status: "yes", children_menus: [], ...body } });

describe("allergies and diets", () => {
  it("are written by the couple, seen on the link and changed there", async () => {
    const ana = await addGuest({ name: "Ana Pop", diet: "  Alergie\n la nuci " });
    expect(await getGuest(ana.id)).toMatchObject({ diet: "Alergie la nuci" });
    const token = await linkFor(ana.id);
    expect(await openLink(token)).toMatchObject({ guests: [{ name: "Ana Pop", diet: "Alergie la nuci" }] });

    // Left out, it stays; emptied, it goes.
    await answer(token, {});
    expect(await getGuest(ana.id)).toMatchObject({ diet: "Alergie la nuci" });
    await answer(token, { diets: { [ana.id]: "Fără gluten" } });
    expect(await getGuest(ana.id)).toMatchObject({ diet: "Fără gluten" });
    // The history's line says nothing about health.
    expect((await lastChange()).summary).not.toContain("gluten");
    await answer(token, { diets: { [ana.id]: " " } });
    expect(await getGuest(ana.id)).toMatchObject({ diet: null });

    expect((await patchGuest(ana.id, { diet: "x".repeat(201) })).status).toBe(422);
  });

  it("of a plus-one named on the link are kept on them, and nobody else's can be written there", async () => {
    const ana = await addGuest({ name: "Ana Pop" });
    const ion = await addGuest({ name: "Ion Dan", diet: "Fără lactate" });
    const token = await linkFor(ana.id);
    const plus_one = { name: "Dan", menu_type: "standard" };
    await answer(token, { plus_one: { ...plus_one, diet: "Fără ou" }, diets: { [ion.id]: "nimic" } });
    expect(await openLink(token)).toMatchObject({ plus_one: { name: "Dan", diet: "Fără ou" } });
    expect(await getGuest(ion.id)).toMatchObject({ diet: "Fără lactate" });

    await answer(token, { plus_one });
    expect(await openLink(token)).toMatchObject({ plus_one: { diet: "Fără ou" } });
    await answer(token, { plus_one: { ...plus_one, diet: null } });
    expect(await openLink(token)).toMatchObject({ plus_one: { diet: null } });
  });

  it("go to the restaurant with the seating CSV", async () => {
    const table = await ok("tables", "POST", { body: { table_type: "guests" } });
    await addGuest({ name: "Ana Pop", table_id: table.id, diet: "Alergie la nuci" });
    const csv = (await call("exportSeating", "GET")).body as string;
    expect(csv).toContain("Alergie la nuci");
  });
});
