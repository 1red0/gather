/** Invite links: who may make them, that each lets one person in, and what stops them from working. */
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { INVITE_RULE } from "@/server/auth/throttle";
import { createUser } from "@/server/auth/new-accounts";
import { setMaster } from "@/server/auth/master";
import { setPassword } from "@/server/auth/change-password";
import { getDb } from "@/server/db";
import { proxy } from "@/proxy";

import {
  MASTER_USERNAME,
  TEST_EVENT_ID,
  TEST_USER,
  addWedding,
  call,
  cookieJar,
  signIn,
  signInAs,
  type Routes,
} from "./helpers";

const DAY = 24 * 60 * 60 * 1000;

const r = async () => ({
  signUp: (await import("@/app/api/auth/sign-up/route")) as Routes,
  me: (await import("@/app/api/auth/me/route")) as Routes,
  invites: (await import("@/app/api/v1/invites/route")) as Routes,
  invite: (await import("@/app/api/v1/invites/[id]/route")) as Routes,
  link: (await import("@/app/api/invite/[token]/route")) as Routes,
  members: (await import("@/app/api/v1/members/route")) as Routes,
  member: (await import("@/app/api/v1/members/[id]/route")) as Routes,
  tasks: (await import("@/app/api/v1/tasks/route")) as Routes,
  open: (await import("@/app/api/v1/weddings/[id]/open/route")) as Routes,
  wedding: (await import("@/app/api/v1/weddings/[id]/route")) as Routes,
});

async function ok(routes: Routes, method: keyof Routes, options?: Parameters<typeof call>[2]) {
  const result = await call(routes, method, options);
  expect(result.status, JSON.stringify(result.body)).toBe(200);
  return result.body;
}

const at = (id: number, body?: object) => ({ params: { id: String(id) }, body });
const idOf = async (username: string) =>
  (await (await getDb()).selectFrom("users").select("id").where("username", "=", username).executeTakeFirstOrThrow())
    .id;
const invite = async (role = "viewer", receipts = "none") =>
  (await ok((await r()).invites, "POST", { body: { role, receipts } })) as { token: string; invite: { id: number } };
const look = async (token: string) => call((await r()).link, "GET", { params: { token } });
const accept = async (token: string) => call((await r()).link, "POST", { params: { token } });
const signUp = async (username: string) => {
  cookieJar.clear();
  return ok((await r()).signUp, "POST", {
    body: { username, email: `${username}@example.com`, password: TEST_USER.password },
  });
};

beforeEach(signIn);
afterEach(() => vi.useRealTimers());

describe("an invite link", () => {
  it("shows the wedding to someone signed out, and lets them in after signing up, once", async () => {
    const routes = await r();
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
    expect(await ok(routes.me, "GET")).toMatchObject({
      role: "editor",
      receipts: "see",
      wedding: { id: TEST_EVENT_ID },
    });
    await ok(routes.tasks, "POST", { body: { title: "Book the band" } });

    await signUp("mihai");
    expect((await look(token)).status).toBe(404);
    expect((await accept(token)).status).toBe(404);
    expect(await ok(routes.me, "GET")).toMatchObject({ wedding: null });
  });

  it("opens its wedding for someone who has another, also when they only view that one", async () => {
    const routes = await r();
    const other = await addWedding("Nunta Irinei", "irina");
    await createUser(await getDb(), "ana", TEST_USER.password, { role: "viewer", eventId: other });
    const { token } = await invite("admin");
    await signInAs("ana");
    expect((await accept(token)).status).toBe(200);
    expect(await ok(routes.me, "GET")).toMatchObject({ role: "admin", weddings: 2, wedding: { id: TEST_EVENT_ID } });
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
    const routes = await r();
    const { token } = await invite();
    const made = Date.now();
    vi.setSystemTime(made + 7 * DAY - 1000);
    expect((await look(token)).status).toBe(200);
    vi.setSystemTime(made + 7 * DAY + 1000);
    expect(await ok(routes.invites, "GET")).toEqual([]);
    expect((await look(token)).status).toBe(404);
    await signUp("ana");
    expect((await accept(token)).status).toBe(404);
  });

  it("stops working when cancelled, and when whoever made it no longer manages the wedding", async () => {
    const routes = await r();
    const cancelled = await invite();
    await ok(routes.invite, "DELETE", at(cancelled.invite.id));
    expect((await look(cancelled.token)).status).toBe(404);
    expect((await call(routes.invite, "DELETE", at(cancelled.invite.id))).status).toBe(404);

    await createUser(await getDb(), "ana", TEST_USER.password, { role: "admin" });
    await signInAs("ana");
    const { token } = await invite("admin");
    await signInAs(TEST_USER.username);
    await ok(routes.member, "PATCH", at(await idOf("ana"), { role: "editor" }));
    expect((await look(token)).status).toBe(404);
    expect(await ok(routes.invites, "GET")).toEqual([]);
    await ok(routes.member, "PATCH", at(await idOf("ana"), { role: "admin" }));
    expect((await look(token)).status).toBe(200);
    await ok(routes.member, "DELETE", at(await idOf("ana")));
    expect((await look(token)).status).toBe(404);
  });

  it("waits until someone with a temporary password chose their own", async () => {
    const { token } = await invite();
    const db = await getDb();
    await signUp("ana");
    await setPassword(db, "ana", TEST_USER.password, { expiresAt: Date.now() + DAY });
    await signInAs("ana");
    expect(await accept(token)).toMatchObject({ status: 403, body: { detail: "Choose your own password first" } });
    await setPassword(db, "ana", TEST_USER.password);
    await signInAs("ana");
    expect((await accept(token)).status).toBe(200);
  });

  it("goes with its wedding", async () => {
    const routes = await r();
    const { token } = await invite();
    await ok(routes.wedding, "DELETE", at(TEST_EVENT_ID, { name: "Nunta" }));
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
    const routes = await r();
    const { invite: made } = await invite();
    const db = await getDb();
    for (const role of ["editor", "viewer"] as const) {
      await createUser(db, `some-${role}`, TEST_USER.password, { role });
      await signInAs(`some-${role}`);
      const refused = [
        await call(routes.invites, "GET"),
        await call(routes.invites, "POST", { body: { role: "viewer" } }),
        await call(routes.invite, "DELETE", at(made.id)),
      ];
      expect(
        refused.map(({ status }) => status),
        role,
      ).toEqual([403, 403, 403]);
    }
    await addWedding("Nunta Irinei", "irina");
    await signInAs("irina");
    expect(await ok(routes.invites, "GET")).toEqual([]);
    expect((await call(routes.invite, "DELETE", at(made.id))).status).toBe(404);
    await signInAs(TEST_USER.username);
    expect(await ok(routes.invites, "GET")).toMatchObject([{ id: made.id }]);
  });

  it("works for the master account in a wedding it isn't part of", async () => {
    const routes = await r();
    const other = await addWedding("Nunta Irinei", "irina");
    await setMaster(await getDb(), TEST_USER.username);
    await ok(routes.open, "POST", at(other));
    const { token } = await invite("editor");
    await signUp("ana");
    expect(await accept(token)).toMatchObject({ status: 200, body: { id: other } });
  });

  it("stores only a hash, and tells the link once", async () => {
    const routes = await r();
    const { token } = await invite();
    const rows = await (await getDb()).selectFrom("event_invites").selectAll().execute();
    expect(JSON.stringify([rows, await ok(routes.invites, "GET")])).not.toContain(token);
  });

  it("refuses a viewer who manages receipts", async () => {
    expect((await call((await r()).invites, "POST", { body: { role: "viewer", receipts: "manage" } })).status).toBe(
      422,
    );
  });
});

it("nobody but the master account sees people they share no wedding with", async () => {
  const routes = await r();
  await addWedding("Nunta Irinei", "irina");
  const answers = [
    await call(routes.members, "GET"),
    await call(routes.invites, "GET"),
    await call(routes.members, "POST", { body: { username: "irina", role: "viewer" } }),
  ];
  const { token } = await invite();
  cookieJar.clear();
  answers.push(await look(token));
  const text = JSON.stringify(answers);
  for (const stranger of ["irina", MASTER_USERNAME]) expect(text).not.toContain(`"${stranger}"`);
  // A link names nobody of the wedding either, until they are in.
  expect(JSON.stringify(answers.at(-1))).not.toContain(TEST_USER.username);
});
