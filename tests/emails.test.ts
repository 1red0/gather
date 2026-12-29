/** Emails: at most one account for each, however people sign in, and never a way in by itself. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { Migrator } from "kysely/migration";
import { beforeEach, describe, expect, it } from "vitest";

import { SESSION_COOKIE } from "@/server/auth/cookie";
import { SIGN_UP_RULE } from "@/server/auth/throttle";
import { createUser } from "@/server/auth/new-accounts";
import { setMaster } from "@/server/auth/master";
import { createDb, getDb } from "@/server/db";
import { buildMigrations } from "@/server/db/migrations";

import {
  ANA,
  DAN,
  OWN_PASSWORD,
  continueWithGoogle,
  googleRoutes,
  linkFromSettings,
  setUpGoogle,
  signUpWithGoogle,
} from "./google-helpers";
import { MASTER_USERNAME, TEST_USER, call, cookieJar, signIn, signInAs, type Routes } from "./helpers";

const r = async () => ({
  ...(await googleRoutes()),
  passwordSignUp: (await import("@/app/api/auth/sign-up/route")) as Routes,
  email: (await import("@/app/api/auth/email/route")) as Routes,
  accounts: (await import("@/app/api/v1/accounts/route")) as Routes,
  account: (await import("@/app/api/v1/accounts/[id]/route")) as Routes,
});

beforeEach(setUpGoogle);

const signUp = async (username: string, email: string) =>
  call((await r()).passwordSignUp, "POST", { body: { username, email, password: OWN_PASSWORD } });
const typeEmail = async (email: string, headers?: Record<string, string>) =>
  call((await r()).email, "PUT", { body: { email }, headers });
const googleSignUp = async (username: string) => call((await r()).signUp, "POST", { body: { username } });
const me = async () => (await call((await r()).me, "GET")).body;
const emailOf = async (username: string) =>
  (await (await getDb()).selectFrom("users").select("email").where("username", "=", username).executeTakeFirstOrThrow())
    .email;
const people = async () =>
  (
    await (
      await getDb()
    )
      .selectFrom("users")
      .select("username")
      .where("username", "!=", MASTER_USERNAME)
      .orderBy("id")
      .execute()
  ).map(({ username }) => username);

const HAS_ACCOUNT = {
  status: 409,
  body: { detail: "There is already an account with this email. Sign in to that one instead." },
};
const SHOUTED = { ...ANA, email: ANA.email.toUpperCase() };

describe("one account per email", () => {
  it("made with a password, then with Google", async () => {
    expect((await signUp("ana", ` ${SHOUTED.email} `)).status).toBe(200);
    expect(await me()).toMatchObject({ email: ANA.email });
    cookieJar.clear();

    // The same email opens nothing by itself, and makes nothing.
    expect(await continueWithGoogle(ANA)).toBe("/sign-up/google");
    expect(cookieJar.has(SESSION_COOKIE)).toBe(false);
    expect((await call((await r()).signUp, "GET")).body).toMatchObject({ email: ANA.email, has_account: true });
    expect(await googleSignUp("ana2")).toEqual(HAS_ACCOUNT);
    expect(await people()).toEqual(["ana"]);

    // With the password they link the one they have.
    expect(
      (await call((await r()).login, "POST", { body: { username: "ana", password: OWN_PASSWORD, link_google: true } }))
        .status,
    ).toBe(200);
    cookieJar.clear();
    expect(await continueWithGoogle(ANA)).toBe("/weddings");
    expect(await me()).toMatchObject({ username: "ana" });
  });

  it("made with Google, then with a password", async () => {
    await signUpWithGoogle("ana");
    cookieJar.clear();
    expect(await signUp("ana2", SHOUTED.email)).toEqual(HAS_ACCOUNT);
    expect(cookieJar.size).toBe(0);
    expect(await people()).toEqual(["ana"]);
  });

  it("made with a password twice, or with two Google accounts", async () => {
    await signUp("ana", ANA.email);
    cookieJar.clear();
    expect(await signUp("ana2", SHOUTED.email)).toEqual(HAS_ACCOUNT);
    await signUpWithGoogle("dan", DAN);
    cookieJar.clear();
    expect(await continueWithGoogle({ ...DAN, sub: "2002" })).toBe("/sign-up/google");
    expect(await googleSignUp("dan2")).toEqual(HAS_ACCOUNT);
    expect(await people()).toEqual(["ana", "dan"]);
  });

  it("typed in Settings by someone from before there were emails, then with Google", async () => {
    await signIn();
    expect(await me()).toMatchObject({ email: null });
    expect(await typeEmail(` ${SHOUTED.email}`)).toEqual({ status: 200, body: { email: ANA.email } });
    cookieJar.clear();
    expect(await continueWithGoogle(SHOUTED)).toBe("/sign-up/google");
    expect(await googleSignUp("ana")).toEqual(HAS_ACCOUNT);
  });
});

describe("linking Google", () => {
  it("makes the account's email the Google account's, which stays after unlinking", async () => {
    await signIn();
    await typeEmail("typed@example.com");
    expect(await linkFromSettings(ANA)).toBe("/settings?google=linked");
    expect(await emailOf(TEST_USER.username)).toBe(ANA.email);
    expect(await typeEmail("typed@example.com")).toEqual({
      status: 409,
      body: { detail: "The email is that of the linked Google account" },
    });

    await call((await r()).link, "DELETE");
    expect(await me()).toMatchObject({ email: ANA.email });
    expect((await typeEmail("typed@example.com")).status).toBe(200);
  });

  it("is refused when another account has its email, from Settings and when signing in", async () => {
    await signUp("ana", ANA.email);
    cookieJar.clear();
    await signIn();
    expect(await linkFromSettings(ANA)).toBe("/settings?google=taken");
    cookieJar.clear();
    await continueWithGoogle(ANA);
    expect(await call((await r()).login, "POST", { body: { ...TEST_USER, link_google: true } })).toEqual({
      status: 409,
      body: { detail: "Another Gather account already has this Google account's email" },
    });
    // Nothing is left of the link.
    expect(await (await getDb()).selectFrom("user_identities").selectAll().execute()).toEqual([]);
    expect(await emailOf(TEST_USER.username)).toBeNull();
  });
});

describe("one's own email", () => {
  it("can be typed again, but not be another account's or no address at all", async () => {
    await signUp("ana", ANA.email);
    await signIn();
    expect((await typeEmail("me@example.com")).status).toBe(200);
    expect((await typeEmail("me@example.com")).status).toBe(200);
    expect(await typeEmail(SHOUTED.email)).toEqual({
      status: 409,
      body: { detail: "Another account already has this email" },
    });
    expect(await typeEmail("not an email")).toEqual({ status: 422, body: { detail: "Enter a valid email address" } });
    expect(await emailOf(TEST_USER.username)).toBe("me@example.com");
    cookieJar.clear();
    expect((await typeEmail("me@example.com")).status).toBe(401);
  });

  it("is also for view-only members and people in no wedding", async () => {
    const db = await getDb();
    await createUser(db, TEST_USER.username, TEST_USER.password);
    await createUser(db, "nasi", TEST_USER.password, { role: "viewer" });
    await signInAs("nasi");
    expect((await typeEmail("nasi@example.com")).status).toBe(200);
    await signUp("ana", ANA.email);
    expect((await typeEmail("ana.new@example.com")).status).toBe(200);
  });

  it("isn't for finding out which emails have an account", async () => {
    await signUp("ana", ANA.email);
    await signIn();
    const from = { "x-forwarded-for": "203.0.113.7" };
    for (let attempt = 0; attempt < SIGN_UP_RULE.max; attempt++)
      expect((await typeEmail(ANA.email, from)).status).toBe(409);
    expect((await typeEmail("free@example.com", from)).status).toBe(429);
  });
});

describe("on the master account's page", () => {
  it("emails can be filled in, corrected and removed, except a linked Google account's", async () => {
    const routes = await r();
    const { id: ana } = (await signUp("ana", "typo@example.com")).body;
    const { id: dan } = await signUpWithGoogle("dan", DAN);
    await signIn();
    const change = (id: number, email: string | null) =>
      call(routes.account, "PATCH", { params: { id: String(id) }, body: { email } });
    expect((await change(ana, ANA.email)).status).toBe(403);
    expect(await emailOf("ana")).toBe("typo@example.com");

    await setMaster(await getDb(), TEST_USER.username);
    expect(await change(ana, SHOUTED.email)).toMatchObject({
      status: 200,
      body: { username: "ana", email: ANA.email, google: false },
    });
    expect((await change(ana, DAN.email)).status).toBe(409);
    expect((await change(ana, "nope")).status).toBe(422);
    expect(await change(ana, null)).toMatchObject({ status: 200, body: { email: null } });
    expect((await change(dan, null)).status).toBe(409);
    expect((await change(999_999, null)).status).toBe(404);
    expect((await call(routes.accounts, "GET")).body).toContainEqual(
      expect.objectContaining({ username: "dan", email: DAN.email, google: true }),
    );
  });
});

it("accounts from before there were emails are kept, with none", async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "gather-emails-"));
  const db = createDb({ dialect: "sqlite", location: path.join(folder, "old.db") }).withoutPlugins();
  try {
    const migrator = new Migrator({ db, provider: { getMigrations: async () => buildMigrations("sqlite") } });
    expect((await migrator.migrateTo("2026_12_26_0003_master_account")).error).toBeUndefined();
    // More than one: having no email isn't an email they share.
    const created_at = Date.now();
    await db
      .insertInto("users")
      .values(["ana", "dan"].map((username) => ({ username, password_hash: "none", created_at })))
      .execute();
    expect((await migrator.migrateToLatest()).error).toBeUndefined();
    expect(await db.selectFrom("users").select(["username", "email"]).orderBy("id").execute()).toEqual([
      { username: "ana", email: null },
      { username: "dan", email: null },
    ]);
  } finally {
    await db.destroy();
    fs.rmSync(folder, { recursive: true, force: true });
  }
});
