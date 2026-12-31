/**
 * Who sees what things cost: an admin gives or takes the permission, and
 * without it no answer, download or history entry holds an amount.
 */
import { beforeEach, describe, expect, it } from "vitest";

import { createUser } from "@/server/auth/new-accounts";
import { setBudgetAccess } from "@/server/auth/memberships";
import { getDb } from "@/server/db";
import type { UserRole } from "@/shared/domain/enums";

import { at, call, ok, refusedWith } from "../support/api";
import { idOf, signIn, signInAs, TEST_USER } from "../support/accounts";

/** Amounts that nothing else in the answers looks like. */
const AMOUNTS = ["7311", "7322", "7333", "7344", "7355", "7366", "7377"];

const GUEST = { guest_type: "friend", guest_side: "bride", menu_type: "standard" };

/** A wedding with an amount in every place that holds one, made by its admin. */
async function pricedWedding() {
  await signIn();
  const venue = await ok("venues", "POST", {
    body: { name: "Lake house", venue_type: "restaurant", price_menu_standard: 7311 },
  });
  const church = await ok("venues", "POST", {
    body: { name: "Saint Mary", venue_type: "church", fees: [{ name: "Priest", amount: 7322 }] },
  });
  const suit = await ok("attires", "POST", {
    body: {
      attire_type: "groom",
      attire_category: "suit",
      price: 7333,
      payments: [{ paid_on: "2026-01-05", amount: 7344, currency: "RON" }],
      planned_payments: [{ due_on: "2027-01-05", amount: 7377 }],
    },
  });
  const guest = await ok("guests", "POST", { body: { ...GUEST, name: "Ana Pop", gift_amount: 7355 } });
  await ok("budget", "PUT", { body: { amount: 7366, currency: "RON" } });
  return { venue, church, suit, guest };
}

/** Signs in as someone in the wedding who doesn't see its budget. */
async function enterWithout(role: UserRole = "editor") {
  const db = await getDb();
  await createUser(db, "ana", TEST_USER.password, { role });
  await setBudgetAccess(db, "ana", "none");
  await signInAs("ana");
}

const latestChange = async (): Promise<number> => (await ok("history", "GET", { query: "limit=1" }))[0].id;

let made: Awaited<ReturnType<typeof pricedWedding>>;
beforeEach(async () => {
  made = await pricedWedding();
});

describe("someone who may not see the budget", () => {
  it("gets no amount in any answer", async () => {
    await enterWithout();
    const answers = [
      await ok("overview", "GET"),
      await ok("venues", "GET"),
      await ok("venue", "GET", at(made.church.id)),
      await ok("attires", "GET"),
      await ok("guests", "GET"),
      await ok("history", "GET", { query: "limit=100" }),
      await ok("exportGuests", "GET"),
    ];
    const text = JSON.stringify(answers);
    // As whole numbers: the time of a change can hold the same digits.
    expect(AMOUNTS.filter((amount) => new RegExp(`(?<!\\d)${amount}(?!\\d)`).test(text))).toEqual([]);
    // The rest is there.
    for (const known of ["Lake house", "Saint Mary", "Ana Pop"]) expect(text).toContain(known);
    expect(await ok("attire", "GET", at(made.suit.id))).toMatchObject({ price: null, payments: [] });
    expect(await ok("exportGuests", "GET")).not.toContain("Gift");
  });

  it("is refused the wedding's budget, and every change of an amount", async () => {
    await enterWithout();
    const refused = { status: 403, body: refusedWith("noBudgetAccess") };
    expect(await call("budget", "GET")).toEqual(refused);
    expect(await call("budget", "PUT", { body: { amount: 1, currency: "RON" } })).toEqual(refused);
    expect(await call("attire", "PATCH", at(made.suit.id, { price: 1 }))).toEqual(refused);
    expect(await call("attire", "PATCH", at(made.suit.id, { payments: [] }))).toEqual(refused);
    expect(await call("venue", "PATCH", at(made.church.id, { fees: [] }))).toEqual(refused);
    expect(await call("guest", "PATCH", at(made.guest.id, { gift_amount: null }))).toEqual(refused);
    expect(await call("guest", "PATCH", at(made.guest.id, { gift_amount_eur: null }))).toEqual(refused);
  });

  it("changes the rest, and the amounts stay as they were", async () => {
    await enterWithout();
    expect(await ok("attire", "PATCH", at(made.suit.id, { description: "Navy" }))).toMatchObject({ price: null });
    await ok("guest", "PATCH", at(made.guest.id, { notes: "Vine cu trenul" }));
    await ok("attires", "POST", { body: { attire_type: "bride", attire_category: "dress" } });

    await signInAs(TEST_USER.username);
    expect(await ok("attire", "GET", at(made.suit.id))).toMatchObject({ description: "Navy", price: 7333 });
    expect(await ok("guest", "GET", at(made.guest.id))).toMatchObject({ gift_amount: 7355 });
  });

  it("can't undo someone else's change of an amount, only their other changes", async () => {
    await ok("attire", "PATCH", at(made.suit.id, { price: 7444 }));
    const priced = await latestChange();
    await ok("attire", "PATCH", at(made.suit.id, { payments: [] }));
    const unpaid = await latestChange();
    await ok("guest", "PATCH", at(made.guest.id, { notes: "Vegetarian" }));
    const noted = await latestChange();

    await enterWithout();
    const refused = { status: 403, body: refusedWith("noBudgetUndo") };
    expect(await call("undo", "POST", at(unpaid))).toEqual(refused);
    expect(await call("undo", "POST", at(priced))).toEqual(refused);
    await ok("undo", "POST", at(noted));
  });

  it("can undo what they did, though it moved a gift they don't see", async () => {
    const dan = await ok("guests", "POST", { body: { ...GUEST, name: "Dan Ionescu" } });
    await enterWithout();
    // The gift moves to whoever brings the other.
    await ok("guestPartner", "PATCH", at(dan.id, { partner_guest_id: made.guest.id }));
    await ok("undo", "POST", at(await latestChange()));
    await signInAs(TEST_USER.username);
    expect(await ok("guest", "GET", at(made.guest.id))).toMatchObject({ gift_amount: 7355, partner_id: null });
  });
});

describe("the permission", () => {
  it("is given and taken by an admin, and counts at once", async () => {
    await enterWithout("viewer");
    expect(await ok("me", "GET")).toMatchObject({ role: "viewer", budget: "none" });

    await signInAs(TEST_USER.username);
    const ana = await idOf("ana");
    expect(await ok("member", "PATCH", at(ana, { budget: "see" }))).toMatchObject({ role: "viewer", budget: "see" });
    await signInAs("ana");
    expect(await ok("budget", "GET")).toEqual({ amount: 7366, currency: "RON" });
    expect(await ok("attire", "GET", at(made.suit.id))).toMatchObject({ price: 7333 });
    expect(await ok("exportGuests", "GET")).toContain("7355");
  });

  it("is always an admin's", async () => {
    await enterWithout("admin");
    expect(await ok("me", "GET")).toMatchObject({ role: "admin", budget: "see" });
    expect(await ok("budget", "GET")).toMatchObject({ amount: 7366 });
  });

  it("comes with an invitation when it was ticked, and not otherwise", async () => {
    for (const [name, asked, given] of [
      ["ion", { budget: "see" }, "see"],
      ["irina", {}, "none"],
    ] as const) {
      await signInAs(TEST_USER.username);
      const { token, invite } = await ok("invites", "POST", { body: { role: "viewer", ...asked } });
      expect(invite).toMatchObject({ budget: given });
      await createUserElsewhere(name);
      await ok("inviteLink", "POST", { params: { token } });
      expect(await ok("me", "GET")).toMatchObject({ role: "viewer", budget: given });
    }
  });
});

/** Someone with an account and no wedding, signed in. */
const createUserElsewhere = (username: string) =>
  ok("signUp", "POST", { body: { username, email: `${username}@example.com`, password: TEST_USER.password } });
