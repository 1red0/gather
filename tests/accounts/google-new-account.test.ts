/** Making an account through Google. */
import { beforeEach, describe, expect, it } from "vitest";
import { GOOGLE_CONFIRMED_COOKIE, GOOGLE_NEW_COOKIE, GOOGLE_TRIP_COOKIE } from "@/server/auth/cookie";
import { GOOGLE_EXPIRED, NEW_ACCOUNT_MS, seal } from "@/server/auth/google";
import { SIGN_UP_RULE } from "@/server/auth/throttle";
import { createUser } from "@/server/auth/new-accounts";
import { getDb } from "@/server/db";
import { ANA, DAN, OWN_PASSWORD, continueWithGoogle, linkFromSettings, setUpGoogle } from "../support/google";
import { call, cookieJar } from "../support/api";
import { TEST_USER, MASTER_USERNAME, signIn } from "../support/accounts";
import { me, links } from "./google";

beforeEach(setUpGoogle);

describe("a new account through Google", () => {
  it("is in no wedding, belongs to its person, and has no password anyone could guess", async () => {
    expect(await continueWithGoogle(ANA)).toBe("/sign-up/google");
    expect((await call("googleSignUp", "GET")).body).toEqual({
      email: ANA.email,
      username: "ana.pop",
      has_account: false,
      next: "/dashboard",
    });
    const created = await call("googleSignUp", "POST", { body: { username: " Ana " } });
    expect(created).toEqual({ status: 200, body: { id: expect.any(Number), username: "ana", next: "/weddings" } });
    expect(await me()).toMatchObject({ username: "ana", wedding: null, weddings: 0 });
    expect(await links()).toEqual([{ user_id: created.body.id, subject: ANA.sub }]);
    const user = await (
      await getDb()
    )
      .selectFrom("users")
      .select(["signed_up", "master"])
      .where("username", "=", "ana")
      .executeTakeFirstOrThrow();
    expect(user).toEqual({ signed_up: 1, master: 0 });

    // The Google account is used up: it can't make a second one.
    expect((await call("googleSignUp", "POST", { body: { username: "ana2" } })).status).toBe(410);
    cookieJar.clear();
    for (const password of ["none", "", OWN_PASSWORD]) {
      expect(await call("login", "POST", { body: { username: "ana", password } })).toEqual({
        status: 401,
        body: { detail: "Incorrect username or password" },
      });
    }
  });

  it("needs a username nobody has, and lets them try another", async () => {
    await createUser(await getDb(), "ana.pop", TEST_USER.password);
    await continueWithGoogle(ANA);
    expect((await call("googleSignUp", "GET")).body.username).toBe("ana.pop2");
    expect(await call("googleSignUp", "POST", { body: { username: "ana.pop" } })).toEqual({
      status: 409,
      body: { detail: "This username is taken. Choose another one." },
    });
    expect((await call("googleSignUp", "POST", { body: { username: "a b" } })).status).toBe(422);
    expect(await links()).toEqual([]);
    expect((await call("googleSignUp", "POST", { body: { username: "ana" } })).status).toBe(200);
  });

  it.each([
    ["Ștefan+nunta@example.com", "stefan.nunta"],
    ["al@example.com", "al2"],
    ["a@example.com", ""],
  ])("suggests a username for %s", async (email, username) => {
    await continueWithGoogle({ ...ANA, email });
    expect((await call("googleSignUp", "GET")).body).toEqual({
      email: email.toLowerCase(),
      username,
      has_account: false,
      next: "/dashboard",
    });
  });

  it("isn't made for a Google account that was linked in the meantime", async () => {
    await continueWithGoogle(ANA);
    const waiting = cookieJar.get(GOOGLE_NEW_COOKIE)!;
    await call("googleSignUp", "POST", { body: { username: "ana" } });
    cookieJar.clear();
    cookieJar.set(GOOGLE_NEW_COOKIE, waiting);
    expect((await call("googleSignUp", "POST", { body: { username: "ana2" } })).status).toBe(409);
    // Nothing is left of the second one.
    expect(
      await (await getDb()).selectFrom("users").select("username").where("username", "!=", MASTER_USERNAME).execute(),
    ).toEqual([{ username: "ana" }]);
  });

  it("needs a Google account this server has just seen", async () => {
    const account = { subject: ANA.sub, email: ANA.email, next: "/dashboard" };
    const good = seal(GOOGLE_NEW_COOKIE, account, NEW_ACCOUNT_MS);
    const [payload, signature] = good.split(".");
    const forged = Buffer.from(
      JSON.stringify({ value: { ...account, subject: DAN.sub }, until: Date.now() + 60_000 }),
    ).toString("base64url");
    const refused = {
      missing: undefined,
      expired: seal(GOOGLE_NEW_COOKIE, account, -1),
      changed: `${forged}.${signature}`,
      unsigned: payload,
      "made for the trip": seal(GOOGLE_TRIP_COOKIE, account, 60_000),
    };
    for (const [name, cookie] of Object.entries(refused)) {
      cookieJar.clear();
      if (cookie) cookieJar.set(GOOGLE_NEW_COOKIE, cookie);
      expect(await call("googleSignUp", "POST", { body: { username: "ana" } }), name).toEqual({
        status: 410,
        body: { detail: GOOGLE_EXPIRED },
      });
    }
    cookieJar.set(GOOGLE_NEW_COOKIE, good);
    expect((await call("googleSignUp", "POST", { body: { username: "ana" } })).status).toBe(200);
  });

  it("counts as a sign-up when slowing down many tries from one network", async () => {
    await createUser(await getDb(), "taken", TEST_USER.password);
    await continueWithGoogle(ANA);
    const attempt = async (username: string) =>
      (await call("googleSignUp", "POST", { body: { username }, headers: { "x-forwarded-for": "203.0.113.7" } }))
        .status;
    for (let count = 0; count < SIGN_UP_RULE.max; count++) expect(await attempt("taken")).toBe(409);
    expect(await attempt("ana")).toBe(429);
  });
});

describe("a Google account waiting for an account", () => {
  /** Leaves ANA waiting, and Google linked to the tester's account as DAN. */
  beforeEach(async () => {
    await signIn();
    await linkFromSettings(DAN);
    cookieJar.clear();
    expect(await continueWithGoogle(ANA)).toBe("/sign-up/google");
    expect(cookieJar.has(GOOGLE_NEW_COOKIE)).toBe(true);
  });

  it("isn't left for the next person at the browser", async () => {
    const waiting = cookieJar.get(GOOGLE_NEW_COOKIE)!;
    expect((await call("login", "POST", { body: TEST_USER })).status).toBe(200);
    expect(cookieJar.has(GOOGLE_NEW_COOKIE), "signing in").toBe(false);

    cookieJar.set(GOOGLE_NEW_COOKIE, waiting);
    cookieJar.set(GOOGLE_CONFIRMED_COOKIE, "anything");
    await call("logout", "POST");
    expect(cookieJar.size, "signing out").toBe(0);

    cookieJar.set(GOOGLE_NEW_COOKIE, waiting);
    expect(await continueWithGoogle(DAN)).toBe("/dashboard");
    expect(cookieJar.has(GOOGLE_NEW_COOKIE), "a Google account that has one").toBe(false);
  });
});
