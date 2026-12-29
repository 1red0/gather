/** Changing one's own username: one account for each, and the history follows it. */
import { beforeEach, describe, expect, it } from "vitest";

import { SIGN_UP_RULE } from "@/lib/auth/throttle";
import { createUser } from "@/lib/auth/users";
import { getDb } from "@/lib/db";
import { acrossEvents } from "@/lib/db/event-scope";

import { TEST_EVENT_ID, TEST_USER, addWedding, call, cookieJar, signIn, signInAs, type Routes } from "./helpers";

const rename = async (username: string, headers?: Record<string, string>) =>
  call((await import("@/app/api/auth/username/route")) as Routes, "PUT", { body: { username }, headers });
const me = async () => (await call((await import("@/app/api/auth/me/route")) as Routes, "GET")).body;
const login = async (username: string) =>
  call((await import("@/app/api/auth/login/route")) as Routes, "POST", {
    body: { username, password: TEST_USER.password },
  });
const addTask = async (title: string) =>
  call((await import("@/app/api/v1/tasks/route")) as Routes, "POST", { body: { title } });
const authors = async () =>
  (
    await acrossEvents(await getDb())
      .selectFrom("audit_log")
      .select("actor")
      .orderBy("id")
      .execute()
  ).map(({ actor }) => actor);

const TAKEN = { status: 409, body: { detail: "This username is taken. Choose another one." } };

beforeEach(signIn);

describe("one's own username", () => {
  it("signs in from then on in place of the old one, and this session goes on", async () => {
    expect(await rename(" Ana.Pop ")).toEqual({ status: 200, body: { username: "ana.pop" } });
    expect(await me()).toMatchObject({ username: "ana.pop" });
    cookieJar.clear();
    expect((await login(TEST_USER.username)).status).toBe(401);
    expect((await login("ANA.pop")).status).toBe(200);
  });

  it("can't be another account's, however it is written, nor break the rules", async () => {
    await createUser(await getDb(), "dan", TEST_USER.password);
    expect(await rename("dan")).toEqual(TAKEN);
    expect(await rename(" DAN")).toEqual(TAKEN);
    expect((await rename("d")).status).toBe(422);
    expect((await rename("ana pop")).status).toBe(422);
    expect(await me()).toMatchObject({ username: TEST_USER.username });
    // Saving the one they have is no conflict.
    expect((await rename(TEST_USER.username)).status).toBe(200);
  });

  it("goes to only one of two people who ask for it at once", async () => {
    const db = await getDb();
    const { changeUsername } = await import("@/lib/auth/users");
    const ids = [
      (await createUser(db, "dan", TEST_USER.password)).id,
      (await createUser(db, "ion", TEST_USER.password)).id,
    ];
    const results = await Promise.allSettled(ids.map((id) => changeUsername(db, id, "mihai")));
    expect(results.map(({ status }) => status).sort()).toEqual(["fulfilled", "rejected"]);
    expect(results.find((result) => result.status === "rejected")?.reason).toMatchObject({
      status: 409,
      detail: TAKEN.body.detail,
    });
  });

  it("is also for view-only members, but not for someone signed out", async () => {
    await createUser(await getDb(), "nasi", TEST_USER.password, "viewer");
    await signInAs("nasi");
    expect((await rename("nasii")).status).toBe(200);
    cookieJar.clear();
    expect((await rename("nimeni")).status).toBe(401);
  });

  it("isn't for finding out which usernames exist", async () => {
    await createUser(await getDb(), "dan", TEST_USER.password);
    const from = { "x-forwarded-for": "203.0.113.8" };
    for (let attempt = 0; attempt < SIGN_UP_RULE.max; attempt++) expect((await rename("dan", from)).status).toBe(409);
    expect((await rename("liber", from)).status).toBe(429);
  });
});

it("the history of every wedding shows the new name, and only on that person's changes", async () => {
  const db = await getDb();
  await addTask("One");
  await createUser(db, "dan", TEST_USER.password, "editor", TEST_EVENT_ID);
  await signInAs("dan");
  await addTask("Two");
  const other = await addWedding("Other", "ion");
  await signInAs("ion");
  await addTask("Three");
  // What the master account does in others' weddings is kept without its name.
  const { id: tester } = await db
    .selectFrom("users")
    .select("id")
    .where("username", "=", TEST_USER.username)
    .executeTakeFirstOrThrow();
  const entry = {
    at: 1,
    user_id: tester,
    action: "update",
    entity: "tasks",
    entity_id: null,
    summary: "",
    before_rows: "[]",
    after_rows: "[]",
    event_id: other,
  };
  await acrossEvents(db)
    .insertInto("audit_log")
    .values([
      { ...entry, actor: TEST_USER.username },
      { ...entry, actor: "Master account" },
    ])
    .execute();

  await signInAs(TEST_USER.username);
  await rename("ana");
  expect(await authors()).toEqual(["ana", "dan", "ion", "ana", "Master account"]);

  // Whoever takes the name it left behind gets none of its past.
  await signInAs("dan");
  expect((await rename(TEST_USER.username)).status).toBe(200);
  expect(await authors()).toEqual(["ana", TEST_USER.username, "ion", "ana", "Master account"]);
});
