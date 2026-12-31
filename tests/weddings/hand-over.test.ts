/** Giving a wedding to another of its members. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createUser } from "@/server/auth/new-accounts";
import { setOwner } from "@/server/auth/memberships";
import { setPassword } from "@/server/auth/change-password";
import { getDb } from "@/server/db";
import { call, ok, at, refusedWith } from "../support/api";
import { TEST_USER, TEST_EVENT_ID, signIn, signInAs, addWedding, idOf } from "../support/accounts";

beforeEach(signIn);

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

/** Offers the tester's wedding to a member. */
const offer = async (username: string, name = "Nunta") =>
  call("weddingOwner", "POST", at(TEST_EVENT_ID, { user_id: await idOf(username), name }));
const take = () => call("weddingOwner", "PUT", at(TEST_EVENT_ID));
const endOffer = () => call("weddingOwner", "DELETE", at(TEST_EVENT_ID));
const wedding = async () => (await ok("weddings", "GET"))[0];

describe("handing a wedding over", () => {
  it("waits for the other one, then makes them its owner and admin, and lets the one before leave", async () => {
    await ok("tasks", "POST", { body: { title: "Book the band" } });
    await createUser(await getDb(), "ana", TEST_USER.password, { role: "viewer" });
    expect(await ok("weddingOwner", "GET", at(TEST_EVENT_ID))).toEqual([
      { id: await idOf("ana"), username: "ana", role: "viewer" },
    ]);
    expect(await offer("ana")).toMatchObject({ status: 200, body: { mine: true, offered_to: "ana" } });
    // Nothing changes until she takes it, and nobody takes it for her.
    expect(await take()).toMatchObject({ status: 409, body: refusedWith("offerGone") });

    await signInAs("ana");
    expect(await wedding()).toMatchObject({ mine: false, role: "viewer", offered_to: null, offered_to_me: true });
    expect(await take()).toMatchObject({ status: 200, body: { mine: true, role: "admin", offered_to_me: false } });
    expect((await take()).status).toBe(409);

    await signInAs(TEST_USER.username);
    // It isn't theirs to take back or delete any more.
    expect(await wedding()).toMatchObject({ mine: false, role: "admin", owner: "ana", can_delete: false });
    expect((await offer("ana")).status).toBe(403);
    expect((await call("weddingOwner", "GET", at(TEST_EVENT_ID))).status).toBe(403);
    expect((await call("wedding", "DELETE", at(TEST_EVENT_ID, { name: "Nunta" }))).status).toBe(403);
    await ok("leaveWedding", "POST", at(TEST_EVENT_ID));

    await signInAs("ana");
    expect(await ok("tasks", "GET")).toMatchObject([{ title: "Book the band" }]);
    expect(await ok("members", "GET")).toHaveLength(1);
  });

  it("asks for the wedding's name", async () => {
    await createUser(await getDb(), "ana", TEST_USER.password, { role: "viewer" });
    expect(await offer("ana", "Another")).toMatchObject({ status: 422, body: refusedWith("wrongWeddingName") });
    expect(await wedding()).toMatchObject({ offered_to: null });
  });

  it("can be turned down, taken back or offered to someone else instead", async () => {
    const db = await getDb();
    await createUser(db, "ana", TEST_USER.password, { role: "viewer" });
    await createUser(db, "dan", TEST_USER.password, { role: "editor" });
    await offer("ana");
    await signInAs("dan");
    expect(await wedding()).toMatchObject({ offered_to: null, offered_to_me: false });
    expect((await endOffer()).status).toBe(403);
    await signInAs("ana");
    expect(await endOffer()).toMatchObject({ status: 200, body: { mine: false, offered_to_me: false } });

    await signInAs(TEST_USER.username);
    await offer("ana");
    expect(await endOffer()).toMatchObject({ status: 200, body: { mine: true, offered_to: null } });
    await offer("ana");
    expect((await offer("dan")).body).toMatchObject({ offered_to: "dan" });
    await signInAs("ana");
    expect((await take()).status).toBe(409);
  });

  it("ends when the one it was offered to leaves", async () => {
    await createUser(await getDb(), "ana", TEST_USER.password, { role: "viewer" });
    await offer("ana");
    await signInAs("ana");
    await ok("leaveWedding", "POST", at(TEST_EVENT_ID));
    await signInAs(TEST_USER.username);
    expect(await wedding()).toMatchObject({ offered_to: null });
  });

  it("is for its owner alone, and goes to another member who uses their account", async () => {
    const db = await getDb();
    await createUser(db, "ana", TEST_USER.password, { role: "admin" });
    await createUser(db, "dan", TEST_USER.password, { role: "admin" });
    await addWedding("Irina și Dan", "irina");
    await createUser(db, "nasii", TEST_USER.password, { role: "viewer" });
    await setPassword(db, "nasii", TEST_USER.password, { expiresAt: Date.now() + 60_000 });
    expect(await offer(TEST_USER.username)).toMatchObject({ body: refusedWith("handOverToOther") });
    expect(await offer("irina")).toMatchObject({ status: 409, body: refusedWith("cannotOwn") });
    // Whoever has the temporary password would own the wedding.
    expect(await offer("nasii")).toMatchObject({ status: 409, body: refusedWith("cannotOwn") });
    await signInAs("ana");
    expect((await offer("dan")).status).toBe(403);

    // Once the owner's account is gone, any admin may say who comes next.
    await db.deleteFrom("users").where("username", "=", TEST_USER.username).execute();
    expect((await offer("dan")).body).toMatchObject({ offered_to: "dan" });
    await signInAs("dan");
    expect((await take()).body).toMatchObject({ mine: true });
  });

  it("works from the command line, for an owner who can't sign in", async () => {
    const db = await getDb();
    await createUser(db, "ana", TEST_USER.password, { role: "viewer" });
    await setOwner(db, "Ana");
    await expect(setOwner(db, "nobody")).rejects.toThrow('User "nobody" not found');
    await signInAs("ana");
    expect(await ok("weddings", "GET")).toMatchObject([{ mine: true, role: "admin" }]);
  });
});
