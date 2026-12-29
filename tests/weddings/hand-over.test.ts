/** Giving a wedding to another of its members. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createUser } from "@/server/auth/new-accounts";
import { setOwner } from "@/server/auth/memberships";
import { setPassword } from "@/server/auth/change-password";
import { getDb } from "@/server/db";
import { call, ok, at } from "../support/api";
import { TEST_USER, TEST_EVENT_ID, signIn, signInAs, addWedding, idOf } from "../support/accounts";

beforeEach(signIn);

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("handing a wedding over", () => {
  it("makes a member its owner and admin, keeps the plan, and lets the one before leave", async () => {
    await ok("tasks", "POST", { body: { title: "Book the band" } });
    await createUser(await getDb(), "ana", TEST_USER.password, { role: "viewer" });
    const ana = await idOf("ana");
    expect(await ok("memberOwner", "POST", at(ana))).toMatchObject([
      { username: "ana", owner: true, role: "admin", receipts: "manage" },
      { username: TEST_USER.username, owner: false, role: "admin" },
    ]);
    // It isn't theirs to take back or delete any more.
    expect((await call("memberOwner", "POST", at(await idOf(TEST_USER.username)))).status).toBe(403);
    expect((await call("wedding", "DELETE", at(TEST_EVENT_ID, { name: "Nunta" }))).status).toBe(403);
    await ok("leaveWedding", "POST", at(TEST_EVENT_ID));

    await signInAs("ana");
    expect(await ok("weddings", "GET")).toMatchObject([{ mine: true, owner: "ana", can_delete: true }]);
    expect(await ok("tasks", "GET")).toMatchObject([{ title: "Book the band" }]);
    expect(await ok("members", "GET")).toHaveLength(1);
  });

  it("is for its owner alone, and goes to another member who uses their account", async () => {
    const db = await getDb();
    await createUser(db, "ana", TEST_USER.password, { role: "admin" });
    await createUser(db, "dan", TEST_USER.password, { role: "admin" });
    await addWedding("Irina și Dan", "irina");
    await createUser(db, "nasii", TEST_USER.password, { role: "viewer" });
    await setPassword(db, "nasii", TEST_USER.password, { expiresAt: Date.now() + 60_000 });
    expect((await call("memberOwner", "POST", at(await idOf(TEST_USER.username)))).status).toBe(409);
    expect((await call("memberOwner", "POST", at(await idOf("irina")))).status).toBe(404);
    // Whoever has the temporary password would own the wedding.
    expect((await call("memberOwner", "POST", at(await idOf("nasii")))).status).toBe(409);
    await signInAs("ana");
    expect((await call("memberOwner", "POST", at(await idOf("dan")))).status).toBe(403);

    // Once the owner's account is gone, any admin may say who comes next.
    await db.deleteFrom("users").where("username", "=", TEST_USER.username).execute();
    await ok("memberOwner", "POST", at(await idOf("dan")));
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
