/** How many weddings an account may own, and who changes that. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createUser } from "@/server/auth/new-accounts";
import { setMaster } from "@/server/auth/master";
import { getDb } from "@/server/db";
import { setCurrentLang, tServer } from "@/shared/i18n";

import { TEST_EVENT_ID, TEST_USER, addWedding, call, signIn, signInAs, type Routes } from "./helpers";

const r = async () => ({
  weddings: (await import("@/app/api/v1/weddings/route")) as Routes,
  wedding: (await import("@/app/api/v1/weddings/[id]/route")) as Routes,
  open: (await import("@/app/api/v1/weddings/[id]/open/route")) as Routes,
  own: (await import("@/app/api/v1/weddings/limit/route")) as Routes,
  usual: (await import("@/app/api/v1/accounts/limit/route")) as Routes,
  account: (await import("@/app/api/v1/accounts/[id]/route")) as Routes,
  owner: (await import("@/app/api/v1/members/[id]/owner/route")) as Routes,
});
const at = (id: number, body?: object) => ({ params: { id: String(id) }, body });
const idOf = async (username: string) =>
  (await (await getDb()).selectFrom("users").select("id").where("username", "=", username).executeTakeFirstOrThrow())
    .id;

const make = async (name = "Another") => call((await r()).weddings, "POST", { body: { name } });
const setUsual = async (limit: unknown) => call((await r()).usual, "PUT", { body: { limit } });
const setLimit = async (username: string, wedding_limit: unknown) =>
  call((await r()).account, "PATCH", at(await idOf(username), { wedding_limit }));

/** Weddings `username` owns, without going through the limit. */
async function own(username: string, count: number) {
  const created_by = await idOf(username);
  await (
    await getDb()
  )
    .insertInto("events")
    .values(Array.from({ length: count }, (_, n) => ({ name: `Own ${n}`, created_by, created_at: 1 })))
    .execute();
}

beforeEach(async () => {
  vi.stubEnv("SUPPORT_EMAIL", "help@example.com");
  await signIn(); // The tester owns the first wedding.
});
afterEach(() => {
  vi.unstubAllEnvs();
  setCurrentLang("en");
});

describe("an account", () => {
  it("makes up to 3 weddings, and another once it deletes one", async () => {
    const routes = await r();
    expect((await call(routes.own, "GET")).body).toEqual({ limit: 3, contact_email: "help@example.com" });
    expect((await make()).status).toBe(200);
    const third = await make("Third");
    expect(third.status).toBe(200);
    const refused = await make();
    expect(refused.status).toBe(409);
    setCurrentLang("ro");
    expect(tServer(refused.body.detail)).toBe("Contul tău a ajuns la limita de nunți (3)");
    expect((await call(routes.wedding, "DELETE", at(third.body.id, { name: "Third" }))).status).toBe(200);
    expect((await make()).status).toBe(200);
  });

  it("doesn't pass the limit with two requests at once", async () => {
    await own(TEST_USER.username, 1);
    const results = await Promise.all([make(), make()]);
    expect(results.map(({ status }) => status).sort()).toEqual([200, 409]);
  });

  it("isn't held back by weddings shared with it", async () => {
    const user_id = await idOf(TEST_USER.username);
    for (const name of ["irina", "dan", "radu"]) {
      const event_id = await addWedding(`Nunta ${name}`, name);
      await (
        await getDb()
      )
        .insertInto("event_members")
        .values({ event_id, user_id, role: "admin", created_at: 1 })
        .execute();
    }
    expect((await make()).status).toBe(200);
  });

  it("isn't handed a wedding at its limit, unless the master account does it", async () => {
    const routes = await r();
    const db = await getDb();
    await createUser(db, "ana", TEST_USER.password, { role: "editor" });
    await own("ana", 3);
    const ana = await idOf("ana");
    expect((await call(routes.owner, "POST", at(ana))).status).toBe(409);
    expect(
      await db.selectFrom("events").select("created_by").where("id", "=", TEST_EVENT_ID).executeTakeFirst(),
    ).toEqual({ created_by: await idOf(TEST_USER.username) });
    await setMaster(db, TEST_USER.username);
    await signInAs(TEST_USER.username);
    expect((await call(routes.owner, "POST", at(ana))).status).toBe(200);
  });
});

describe("the master account", () => {
  beforeEach(async () => {
    await addWedding("Nunta Irinei", "irina");
    await setMaster(await getDb(), TEST_USER.username);
    await signInAs(TEST_USER.username);
  });

  it("has no limit itself", async () => {
    await own(TEST_USER.username, 5);
    expect((await call((await r()).own, "GET")).body.limit).toBeNull();
    expect((await make()).status).toBe(200);
    expect((await setLimit(TEST_USER.username, 2)).status).toBe(409);
  });

  it("changes the usual limit, and one account's, which then no longer follows it", async () => {
    expect((await setUsual(5)).body).toEqual({ limit: 5 });
    expect((await setUsual(1)).body).toEqual({ limit: 1 });
    expect((await call((await r()).usual, "GET")).body).toEqual({ limit: 1 });
    await signInAs("irina");
    expect((await make()).status).toBe(409);
    await signInAs(TEST_USER.username);
    expect((await setLimit("irina", 2)).body).toMatchObject({ username: "irina", wedding_limit: 2 });
    await signInAs("irina");
    expect((await make()).status).toBe(200);
    expect((await make()).status).toBe(409);
    await signInAs(TEST_USER.username);
    expect((await setLimit("irina", null)).body).toMatchObject({ wedding_limit: null });
  });

  it("takes nothing away with a lower limit", async () => {
    const routes = await r();
    await own("irina", 3);
    await setLimit("irina", 1);
    await signInAs("irina");
    expect((await call(routes.weddings, "GET")).body).toMatchObject([{ mine: true }]);
    expect(
      await (
        await getDb()
      )
        .selectFrom("events")
        .select("id")
        .where("created_by", "=", await idOf("irina"))
        .execute(),
    ).toHaveLength(4);
  });

  it("types a whole number from 1", async () => {
    for (const wrong of [0, 1.5, "2", 1001]) {
      expect((await setUsual(wrong)).status).toBe(422);
      expect((await setLimit("irina", wrong)).status).toBe(422);
    }
    expect((await setUsual(null)).status).toBe(422);
  });

  it("is the only one that sees or changes them", async () => {
    await signInAs("irina");
    expect((await call((await r()).usual, "GET")).status).toBe(403);
    expect((await setUsual(9)).status).toBe(403);
    expect((await setLimit("irina", 9)).status).toBe(403);
  });
});
