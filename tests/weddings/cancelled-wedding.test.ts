/** A wedding that no longer takes place: read-only, said on the links, and deleted 30 days later. */
import { beforeEach, describe, expect, it } from "vitest";

import { getDb } from "@/server/db";

import { addWedding, join, signIn, signInAs, TEST_EVENT_ID, TEST_USER } from "../support/accounts";
import { at, call, cookieJar, ok, refusedWith } from "../support/api";
import { addGuest } from "../support/guests";

const DAY = 24 * 60 * 60 * 1000;
const mine = at(TEST_EVENT_ID);

const cancelledSince = async (days: number) =>
  (await getDb())
    .updateTable("events")
    .set({ cancelled_at: Date.now() - days * DAY })
    .where("id", "=", TEST_EVENT_ID)
    .execute();

beforeEach(async () => {
  await signIn();
  await addWedding("Altă nuntă", "vecina");
  await join("vecina", TEST_EVENT_ID, "admin");
  const db = await getDb();
  const { id } = await db
    .selectFrom("users")
    .select("id")
    .where("username", "=", TEST_USER.username)
    .executeTakeFirstOrThrow();
  await db.updateTable("events").set({ created_by: id }).where("id", "=", TEST_EVENT_ID).execute();
});

describe("a cancelled wedding", () => {
  it("can only be read, and says so on RSVP links, until its owner takes it back", async () => {
    const guest = await addGuest({ name: "Radu" });
    const { token } = await ok("rsvpLink", "POST", at(guest.id));
    const link = { params: { token: String(token) } };
    expect(await ok("cancelWedding", "POST", mine)).toMatchObject({ cancelled_at: expect.any(Number) });
    expect(await ok("me", "GET")).toMatchObject({ wedding: { cancelled_at: expect.any(Number) } });

    const refused = await call("guest", "PATCH", at(guest.id, { name: "Dan" }));
    expect(refused.status).toBe(403);
    expect(refused.body).toMatchObject(refusedWith("weddingCancelled"));
    expect((await ok("guest", "GET", at(guest.id))).name).toBe("Radu");

    for (const answer of [
      await call("publicRsvp", "GET", link),
      await call("publicRsvp", "POST", { ...link, body: { status: "yes" } }),
      await call("publicRsvpCalendar", "GET", link),
    ]) {
      expect(answer.status).toBe(410);
      expect(answer.body).toMatchObject(refusedWith("weddingNotHappening"));
    }

    expect(await ok("cancelWedding", "DELETE", mine)).toMatchObject({ cancelled_at: null });
    await ok("guest", "PATCH", at(guest.id, { name: "Dan" }));
    await ok("publicRsvp", "GET", link);
  });

  it("is cancelled only by its owner, and keeps its days when that is asked again", async () => {
    await signInAs("vecina");
    const refused = await call("cancelWedding", "POST", mine);
    expect(refused.status).toBe(403);
    expect(refused.body).toMatchObject(refusedWith("ownerOnlyCancel"));

    await signInAs(TEST_USER.username);
    await cancelledSince(20);
    const { cancelled_at } = await ok("cancelWedding", "POST", mine);
    expect(cancelled_at).toBeLessThan(Date.now() - 19 * DAY);
  });

  it("is deleted 30 days later, the next time anyone opens the app, and no other wedding is", async () => {
    await addGuest({ name: "Radu" });
    await cancelledSince(29);
    await signInAs("vecina");
    await ok("me", "GET");
    const db = await getDb();
    const weddings = async () =>
      (await db.selectFrom("events").select("name").orderBy("id").execute()).map(({ name }) => name);
    expect(await weddings()).toEqual(["Nunta", "Altă nuntă"]);

    await cancelledSince(31);
    expect(await ok("me", "GET")).toMatchObject({ wedding: { name: "Altă nuntă", cancelled_at: null }, weddings: 1 });
    expect(await weddings()).toEqual(["Altă nuntă"]);
    cookieJar.clear();
  });
});
