/** What an account may do in each wedding it is a member of. */
import { beforeEach, describe, expect, it } from "vitest";
import { createUser } from "@/server/auth/new-accounts";
import { setReceiptAccess, setRole } from "@/server/auth/memberships";
import { getDb } from "@/server/db";
import { call, ok, at, cookieJar } from "../support/api";
import { TEST_USER, TEST_EVENT_ID, signIn, signInAs, addWedding } from "../support/accounts";
import { OTHER } from "./planned-wedding";

describe("the members of a wedding", () => {
  let otherEvent: number;
  const idOf = async (username: string) =>
    (await (await getDb()).selectFrom("users").select("id").where("username", "=", username).executeTakeFirstOrThrow())
      .id;
  const join = async (username: string, eventId: number, role: "admin" | "editor" | "viewer") =>
    (await getDb())
      .insertInto("event_members")
      .values({ event_id: eventId, user_id: await idOf(username), role, budget: "see", created_at: Date.now() })
      .execute();
  const use = async (eventId: number | null) =>
    (await getDb()).updateTable("sessions").set({ event_id: eventId }).execute();

  beforeEach(async () => {
    await signIn();
    otherEvent = await addWedding("Nunta Irinei", OTHER);
  });

  it("are managed by its own admins only", async () => {
    const tester = await idOf(TEST_USER.username);
    await signInAs(OTHER);
    expect((await ok("members", "GET")).map((member: { username: string }) => member.username)).toEqual([OTHER]);
    for (const attempt of [
      call("member", "PATCH", at(tester, { role: "viewer" })),
      call("member", "DELETE", at(tester)),
    ]) {
      expect((await attempt).status).toBe(404);
    }
    await createUser(await getDb(), "nasa", TEST_USER.password, { role: "viewer", eventId: otherEvent });
    await signInAs(TEST_USER.username);
    expect((await ok("members", "GET")).map(({ username }: { username: string }) => username)).toEqual([
      TEST_USER.username,
    ]);
  });

  it("can have another role and other receipts in each wedding", async () => {
    await join(TEST_USER.username, otherEvent, "viewer");
    // Without a choice, the wedding they joined first.
    expect(await ok("me", "GET")).toMatchObject({ role: "admin", receipts: "manage" });
    await ok("tasks", "POST", { body: { title: "In the first" } });

    await use(otherEvent);
    expect(await ok("me", "GET")).toMatchObject({ role: "viewer", receipts: "none" });
    expect(await ok("tasks", "GET")).toEqual([]);
    expect((await call("tasks", "POST", { body: { title: "No" } })).status).toBe(403);
    expect((await call("files", "GET")).status).toBe(403);
    expect((await call("members", "GET")).status).toBe(403);
  });

  it("stay in the same wedding when they change their password", async () => {
    await join(TEST_USER.username, otherEvent, "viewer");
    await use(otherEvent);
    await ok("password", "PUT", {
      body: { current_password: TEST_USER.password, new_password: "a brand new password" },
    });
    expect(await ok("me", "GET")).toMatchObject({ role: "viewer" });
  });

  it("keep their account and their other wedding when they are taken out of one", async () => {
    await createUser(await getDb(), "ana", TEST_USER.password, { role: "editor" });
    await join("ana", otherEvent, "editor");
    await signInAs("ana");
    await use(otherEvent);
    const session = new Map(cookieJar);

    await signInAs(OTHER);
    await ok("member", "DELETE", at(await idOf("ana")));
    cookieJar.clear();
    session.forEach((value, name) => cookieJar.set(name, value));
    await ok("tasks", "POST", { body: { title: "Back in the first" } });

    await signInAs(TEST_USER.username);
    expect((await ok("tasks", "GET")).map((task: { title: string }) => task.title)).toEqual(["Back in the first"]);
  });

  it("without any wedding, an account signs in but opens no plan", async () => {
    await (await getDb()).deleteFrom("event_members").where("event_id", "=", TEST_EVENT_ID).execute();
    await signInAs(TEST_USER.username);
    expect(await ok("me", "GET")).toMatchObject({ role: "viewer", receipts: "none", wedding: null });
    for (const route of ["guests", "members"] as const) expect((await call(route, "GET")).status).toBe(403);
  });

  it("are given access from the command line in the first wedding", async () => {
    const db = await getDb();
    await createUser(db, "ana", TEST_USER.password);
    await setRole(db, "ana", "viewer");
    await setReceiptAccess(db, "ana", "see");
    await signInAs("ana");
    expect(await ok("me", "GET")).toMatchObject({ role: "viewer", receipts: "see" });
    await expect(setRole(db, OTHER, "viewer")).rejects.toThrow(/not found/);
  });
});
