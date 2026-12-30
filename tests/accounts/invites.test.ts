/** Invite links: who may make them, that each lets one person in, and what stops them from working. */
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { INVITE_RULE } from "@/server/auth/throttle";
import { createUser } from "@/server/auth/new-accounts";
import { setMaster } from "@/server/auth/master";
import { setPassword } from "@/server/auth/change-password";
import { getDb } from "@/server/db";
import { proxy } from "@/proxy";

import { call, ok, at, cookieJar, refusedWith } from "../support/api";
import { TEST_USER, MASTER_USERNAME, TEST_EVENT_ID, signIn, signInAs, addWedding, idOf } from "../support/accounts";

const DAY = 24 * 60 * 60 * 1000;
const invite = async (role = "viewer", receipts = "none") =>
  (await ok("invites", "POST", { body: { role, receipts } })) as { token: string; invite: { id: number } };
const look = async (token: string) => call("inviteLink", "GET", { params: { token } });
const accept = async (token: string) => call("inviteLink", "POST", { params: { token } });
const signUp = async (username: string) => {
  cookieJar.clear();
  return ok("signUp", "POST", {
    body: { username, email: `${username}@example.com`, password: TEST_USER.password },
  });
};

beforeEach(signIn);
afterEach(() => vi.useRealTimers());

describe("an invite link", () => {
  it("shows the wedding to someone signed out, and lets them in after signing up, once", async () => {
    const { token } = await invite("editor", "see");
    cookieJar.clear();
    expect(await look(token)).toMatchObject({
      status: 200,
      body: { wedding: "Nunta", role: "editor", username: null, joined: false },
    });
    expect((await accept(token)).status).toBe(401);

    await signUp("ana");
    expect((await look(token)).body).toMatchObject({ username: "ana", joined: false });
    expect(await accept(token)).toMatchObject({ status: 200, body: { id: TEST_EVENT_ID, palette: "green" } });
    expect(await ok("me", "GET")).toMatchObject({
      role: "editor",
      receipts: "see",
      wedding: { id: TEST_EVENT_ID },
    });
    await ok("tasks", "POST", { body: { title: "Book the band" } });
    // Opened again from the chat where it was sent, also when a link nobody used would be gone.
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 8 * DAY });
    await signInAs("ana");
    expect((await look(token)).body).toMatchObject({ username: "ana", wedding: "Nunta", joined: true, used: true });
    expect((await accept(token)).status).toBe(404);

    await signUp("mihai");
    expect((await look(token)).status).toBe(404);
    expect((await accept(token)).status).toBe(404);
    expect(await ok("me", "GET")).toMatchObject({ wedding: null });
  });

  it("opens its wedding for someone who has another, also when they only view that one", async () => {
    const other = await addWedding("Nunta Irinei", "irina");
    await createUser(await getDb(), "ana", TEST_USER.password, { role: "viewer", eventId: other });
    const { token } = await invite("admin");
    await signInAs("ana");
    expect((await accept(token)).status).toBe(200);
    expect(await ok("me", "GET")).toMatchObject({ role: "admin", weddings: 2, wedding: { id: TEST_EVENT_ID } });
  });

  it("is forgotten when whoever used it leaves the wedding, and isn't on the list meanwhile", async () => {
    const admin = new Map(cookieJar);
    const { token } = await invite();
    await signUp("ana");
    await accept(token);
    const ana = new Map(cookieJar);
    admin.forEach((value, name) => cookieJar.set(name, value));
    expect(await ok("invites", "GET")).toEqual([]);
    await ok("member", "DELETE", at(await idOf("ana")));
    cookieJar.clear();
    ana.forEach((value, name) => cookieJar.set(name, value));
    expect((await look(token)).status).toBe(404);
    expect(await (await getDb()).selectFrom("event_invites").selectAll().execute()).toEqual([]);
  });

  it("says who it is for on the list alone, and who sent it to whoever opens it", async () => {
    const make = (name: string) => ok("invites", "POST", { body: { role: "viewer", name } });
    const { token } = (await make("  Nașa ")) as { token: string };
    await make("");
    expect(await ok("invites", "GET")).toMatchObject([{ name: null }, { name: "Nașa" }]);
    expect((await call("invites", "POST", { body: { role: "viewer", name: "a".repeat(81) } })).status).toBe(422);

    await signUp("ana");
    const seen = (await look(token)).body;
    expect(seen).toMatchObject({ from: TEST_USER.username });
    expect(JSON.stringify(seen)).not.toContain("Nașa");
    await accept(token);
    const left = await (await getDb()).selectFrom("event_invites").select(["name", "member_id"]).execute();
    expect(left.filter(({ member_id }) => member_id !== null)).toMatchObject([{ name: null }]);
  });

  it("doesn't name the master account in a wedding it isn't part of", async () => {
    await addWedding("Nunta Irinei", "irina");
    await setMaster(await getDb(), "irina");
    await signInAs("irina");
    const { id } = ((await ok("weddings", "GET")) as Array<{ id: number; name: string }>).find(
      ({ name }) => name === "Nunta",
    )!;
    await ok("openWedding", "POST", at(id));
    const { token } = await invite();
    cookieJar.clear();
    expect((await look(token)).body).toMatchObject({ wedding: "Nunta", from: null });
  });

  it("is deleted with its name once it has expired, when someone signs in", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    await ok("invites", "POST", { body: { role: "viewer", name: "Nașa" } });
    vi.setSystemTime(Date.now() + 7 * DAY + 1000);
    await signInAs(TEST_USER.username);
    expect(await (await getDb()).selectFrom("event_invites").select("id").execute()).toEqual([]);
  });

  it("lets in only one of two people at once", async () => {
    const { token } = await invite();
    await signUp("ana");
    const ana = new Map(cookieJar);
    await signUp("mihai");
    const first = accept(token);
    cookieJar.clear();
    ana.forEach((value, name) => cookieJar.set(name, value));
    const statuses = (await Promise.all([first, accept(token)])).map(({ status }) => status);
    expect(statuses.filter((status) => status === 200)).toHaveLength(1);
    const members = await (
      await getDb()
    )
      .selectFrom("event_members")
      .select("id")
      .where("event_id", "=", TEST_EVENT_ID)
      .execute();
    expect(members).toHaveLength(2);
  });

  it("isn't used up by a member or the master account, whose access stays as it is", async () => {
    const { token } = await invite("viewer");
    expect((await look(token)).body).toMatchObject({ joined: true });
    expect((await accept(token)).status).toBe(409);
    await addWedding("Nunta Irinei", "irina");
    await setMaster(await getDb(), "irina");
    await signInAs("irina");
    expect((await look(token)).body).toMatchObject({ joined: true });
    expect((await accept(token)).status).toBe(409);
    await signUp("ana");
    expect((await accept(token)).status).toBe(200);
  });

  it("works for 7 days", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const { token } = await invite();
    const made = Date.now();
    vi.setSystemTime(made + 7 * DAY - 1000);
    expect((await look(token)).status).toBe(200);
    vi.setSystemTime(made + 7 * DAY + 1000);
    expect(await ok("invites", "GET")).toEqual([]);
    expect((await look(token)).status).toBe(404);
    await signUp("ana");
    expect((await accept(token)).status).toBe(404);
  });

  it("stops working when cancelled, and when whoever made it no longer manages the wedding", async () => {
    const cancelled = await invite();
    await ok("invite", "DELETE", at(cancelled.invite.id));
    expect((await look(cancelled.token)).status).toBe(404);
    expect((await call("invite", "DELETE", at(cancelled.invite.id))).status).toBe(404);

    await createUser(await getDb(), "ana", TEST_USER.password, { role: "admin" });
    await signInAs("ana");
    const { token } = await invite("admin");
    await signInAs(TEST_USER.username);
    await ok("member", "PATCH", at(await idOf("ana"), { role: "editor" }));
    expect((await look(token)).status).toBe(404);
    expect(await ok("invites", "GET")).toEqual([]);
    await ok("member", "PATCH", at(await idOf("ana"), { role: "admin" }));
    expect((await look(token)).status).toBe(200);
    await ok("member", "DELETE", at(await idOf("ana")));
    expect((await look(token)).status).toBe(404);
  });

  it("waits until someone with a temporary password chose their own", async () => {
    const { token } = await invite();
    const db = await getDb();
    await signUp("ana");
    await setPassword(db, "ana", TEST_USER.password, { expiresAt: Date.now() + DAY });
    await signInAs("ana");
    expect(await accept(token)).toMatchObject({ status: 403, body: refusedWith("chooseOwnPassword") });
    await setPassword(db, "ana", TEST_USER.password);
    await signInAs("ana");
    expect((await accept(token)).status).toBe(200);
  });

  it("goes with its wedding", async () => {
    const { token } = await invite();
    await ok("wedding", "DELETE", at(TEST_EVENT_ID, { name: "Nunta" }));
    expect((await look(token)).status).toBe(404);
  });

  it("can't be guessed", async () => {
    cookieJar.clear();
    for (let index = 0; index < INVITE_RULE.max; index++) expect((await look(`guess-${index}`)).status).toBe(404);
    expect((await look("one more")).status).toBe(429);
  });

  it("opens without signing in first", () => {
    for (const path of ["/invite/abc", "/api/invite/abc"]) {
      expect(proxy(new NextRequest(`http://test.local${path}`)).headers.get("x-middleware-next"), path).toBe("1");
    }
  });
});

describe("making invite links", () => {
  it("is for the wedding's admins, who see their own wedding's only", async () => {
    const { invite: made } = await invite();
    const db = await getDb();
    for (const role of ["editor", "viewer"] as const) {
      await createUser(db, `some-${role}`, TEST_USER.password, { role });
      await signInAs(`some-${role}`);
      const refused = [
        await call("invites", "GET"),
        await call("invites", "POST", { body: { role: "viewer" } }),
        await call("invite", "DELETE", at(made.id)),
      ];
      expect(
        refused.map(({ status }) => status),
        role,
      ).toEqual([403, 403, 403]);
    }
    await addWedding("Nunta Irinei", "irina");
    await signInAs("irina");
    expect(await ok("invites", "GET")).toEqual([]);
    expect((await call("invite", "DELETE", at(made.id))).status).toBe(404);
    await signInAs(TEST_USER.username);
    expect(await ok("invites", "GET")).toMatchObject([{ id: made.id }]);
  });

  it("works for the master account in a wedding it isn't part of", async () => {
    const other = await addWedding("Nunta Irinei", "irina");
    await setMaster(await getDb(), TEST_USER.username);
    await ok("openWedding", "POST", at(other));
    const { token } = await invite("editor");
    await signUp("ana");
    expect(await accept(token)).toMatchObject({ status: 200, body: { id: other } });
  });

  it("stores only a hash, and tells the link once", async () => {
    const { token } = await invite();
    const rows = await (await getDb()).selectFrom("event_invites").selectAll().execute();
    expect(JSON.stringify([rows, await ok("invites", "GET")])).not.toContain(token);
  });

  it("refuses a viewer who manages receipts", async () => {
    expect((await call("invites", "POST", { body: { role: "viewer", receipts: "manage" } })).status).toBe(422);
  });
});

it("nobody but the master account sees people they share no wedding with", async () => {
  await addWedding("Nunta Irinei", "irina");
  const answers = [
    await call("members", "GET"),
    await call("invites", "GET"),
    await call("members", "POST", { body: { username: "irina", role: "viewer" } }),
  ];
  const { token } = await invite();
  cookieJar.clear();
  answers.push(await look(token));
  const text = JSON.stringify(answers);
  for (const stranger of ["irina", MASTER_USERNAME]) expect(text).not.toContain(`"${stranger}"`);
  // Of the people in the wedding, a link names only the one who sent it.
  expect(answers.at(-1)).toMatchObject({ body: { from: TEST_USER.username, username: null } });
});
