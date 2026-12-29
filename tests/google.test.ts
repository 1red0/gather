/** Sign in with Google: the trip there and back, new accounts, and linking one to an account. Google itself is made up here. */
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { GOOGLE_CONFIRMED_COOKIE, GOOGLE_NEW_COOKIE, GOOGLE_TRIP_COOKIE, SESSION_COOKIE } from "@/server/auth/cookie";
import { GOOGLE_EXPIRED, NEW_ACCOUNT_MS, seal } from "@/server/auth/google";
import { LOGIN_RULE, SIGN_UP_RULE } from "@/server/auth/throttle";
import { createUser } from "@/server/auth/new-accounts";
import { deleteUser, setMaster } from "@/server/auth/master";
import { setPassword } from "@/server/auth/change-password";
import { createDb, getDb, migrateToLatest } from "@/server/db";
import { copyAllData } from "@/server/db/copy";
import { pathAfterSignIn } from "@/shared/domain/paths";
import { proxy } from "@/proxy";

import {
  ANA,
  CLIENT_ID,
  DAN,
  OWN_PASSWORD,
  askToLink,
  claimsFor,
  comeBack,
  confirmWithGoogle,
  continueWithGoogle,
  googleRoutes,
  googleSays,
  linkFromSettings,
  setUpGoogle,
  signUpWithGoogle,
  start,
  visit,
} from "./google-helpers";
import { MASTER_USERNAME, TEST_USER, call, cookieJar, signIn, signInAs, type Routes } from "./helpers";

beforeEach(setUpGoogle);

const me = async () => (await call((await googleRoutes()).me, "GET")).body;
const links = async () =>
  (await getDb()).selectFrom("user_identities").select(["user_id", "subject"]).orderBy("id").execute();

describe("going to Google", () => {
  it("asks who they are, with a state, a nonce and a code challenge this browser keeps", async () => {
    const routes = await googleRoutes();
    const url = new URL(await visit(routes.start, "", { host: "gather.example", "x-forwarded-proto": "https" }));
    expect(`${url.origin}${url.pathname}`).toBe("https://accounts.google.com/o/oauth2/v2/auth");
    const asked = url.searchParams;
    expect(Object.fromEntries(asked)).toMatchObject({
      client_id: CLIENT_ID,
      redirect_uri: "https://gather.example/api/auth/google/callback",
      response_type: "code",
      scope: "openid email",
      code_challenge_method: "S256",
    });
    expect(url.href).not.toContain(process.env.GOOGLE_CLIENT_SECRET);
    expect(asked.get("state")).not.toBe((await start()).get("state"));

    const last = await start();
    const sent = googleSays(claimsFor(last, ANA));
    await visit(routes.callback, new URLSearchParams({ state: last.get("state")!, code: "a-code" }));
    expect(sent).toHaveLength(1);
    expect(sent[0].get("code")).toBe("a-code");
    expect(createHash("sha256").update(sent[0].get("code_verifier")!).digest("base64url")).toBe(
      last.get("code_challenge"),
    );
  });

  it("goes nowhere when the server has no Google client", async () => {
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "");
    const routes = await googleRoutes();
    expect(await visit(routes.start)).toBe("/login?google=failed");
    expect(await visit(routes.callback, "state=a&code=b")).toBe("/login?google=failed");
    expect((await call(routes.signUp, "GET")).status).toBe(404);
    await signIn();
    expect((await call(routes.link, "GET")).body).toEqual({
      available: false,
      confirmed: false,
      email: null,
      linked: false,
      has_password: true,
    });
  });

  it("is open to someone signed out, unlike linking", () => {
    const status = (path: string) =>
      proxy(new NextRequest(`http://test.local${path}`)).headers.get("x-middleware-next");
    for (const path of ["/sign-up/google", "/api/auth/google", "/api/auth/google/callback", "/api/auth/google/sign-up"])
      expect(status(path), path).toBe("1");
    for (const path of ["/api/auth/google/link", "/api/auth/google/confirm", "/api/auth/email"])
      expect(status(path), path).toBeNull();
  });
});

describe("coming back from Google", () => {
  it("signs in the account it is linked to, where they were going", async () => {
    await signIn();
    expect(await linkFromSettings(ANA)).toBe("/settings?google=linked");
    cookieJar.clear();
    // Google's id counts, not the email, which may change.
    expect(await continueWithGoogle({ ...ANA, email: "new@example.com" }, "/guests?side=bride")).toBe(
      "/guests?side=bride",
    );
    expect(await me()).toMatchObject({ username: TEST_USER.username, role: "admin" });
    cookieJar.clear();
    expect(await continueWithGoogle(ANA, "https://evil.example/")).toBe("/dashboard");
  });

  it("opens the Weddings page for someone in none", async () => {
    await signUpWithGoogle("ana");
    cookieJar.clear();
    expect(await continueWithGoogle(ANA, "/guests")).toBe("/weddings");
    expect(await me()).toMatchObject({ username: "ana", weddings: 0 });
  });

  it("signs nobody in with a Google account that isn't linked, whatever its email", async () => {
    await createUser(await getDb(), "ana.pop", TEST_USER.password);
    expect(await continueWithGoogle(ANA)).toBe("/sign-up/google");
    expect(cookieJar.has(SESSION_COOKIE)).toBe(false);
    expect(await links()).toEqual([]);
  });

  it("keeps out a blocked account, and makes no second one with its Google account", async () => {
    await signUpWithGoogle("ana");
    await (await getDb()).updateTable("users").set({ blocked_at: 1 }).where("username", "=", "ana").execute();
    cookieJar.clear();
    expect(await continueWithGoogle(ANA)).toBe("/login?google=blocked");
    expect(cookieJar.has(SESSION_COOKIE)).toBe(false);
  });

  it("refuses an email Google hasn't verified", async () => {
    expect(await continueWithGoogle({ ...ANA, email_verified: false })).toBe("/login?google=unverified");
    expect(await continueWithGoogle({ sub: ANA.sub })).toBe("/login?google=unverified");
    expect(cookieJar.size).toBe(0);
  });

  it("refuses an answer to another trip, or to one that is over", async () => {
    const { callback } = await googleRoutes();
    const asked = await start();
    const answer = new URLSearchParams({ state: asked.get("state")!, code: "a-code" });
    const sent = googleSays(claimsFor(asked, ANA));

    expect(await visit(callback, "state=somebody-elses&code=a-code")).toBe("/login?google=failed");
    // That ended the trip: the right answer is too late.
    expect(await visit(callback, answer)).toBe("/login?google=failed");
    expect(sent).toEqual([]);
    expect(cookieJar.size).toBe(0);
  });

  it.each([
    ["for another app", { aud: "another-app" }],
    ["from someone else", { iss: "https://accounts.example.com" }],
    ["about another sign-in", { nonce: "another" }],
    ["that has expired", { exp: Math.floor(Date.now() / 1000) - 1 }],
  ])("refuses an ID token %s", async (_name, wrong) => {
    expect(await continueWithGoogle({ ...ANA, ...wrong })).toBe("/login?google=failed");
    expect(cookieJar.size).toBe(0);
  });

  it("says when they cancelled", async () => {
    const asked = await start();
    expect(
      await visit(
        (await googleRoutes()).callback,
        new URLSearchParams({ state: asked.get("state")!, error: "access_denied" }),
      ),
    ).toBe("/login?google=cancelled");
  });

  it("leads to an invitation however they sign in, also with no wedding or after a failure", async () => {
    const invitation = "/invite/abc";
    const asked = await start(invitation);
    expect(
      await visit(
        (await googleRoutes()).callback,
        new URLSearchParams({ state: asked.get("state")!, error: "access_denied" }),
      ),
    ).toBe("/login?google=cancelled&next=%2Finvite%2Fabc");

    expect(await continueWithGoogle(ANA, invitation)).toBe("/sign-up/google");
    const { signUp } = await googleRoutes();
    expect((await call(signUp, "GET")).body).toMatchObject({ next: invitation });
    expect((await call(signUp, "POST", { body: { username: "ana" } })).body).toMatchObject({
      username: "ana",
      next: invitation,
    });
    // In no wedding yet: only an invitation doesn't wait for one.
    expect(await continueWithGoogle(ANA, invitation)).toBe(invitation);
    expect(await continueWithGoogle(ANA, "/guests")).toBe("/weddings");
  });

  it("slows down failures from one network, and never logs what Google answered", async () => {
    const { callback } = await googleRoutes();
    const attempt = async () => {
      const asked = await start();
      vi.stubGlobal("fetch", async () =>
        Response.json({ error: "invalid_grant", id_token: "a-token" }, { status: 400 }),
      );
      return visit(callback, new URLSearchParams({ state: asked.get("state")!, code: "made-up" }), {
        "x-forwarded-for": "203.0.113.7",
      });
    };
    for (let count = 0; count < LOGIN_RULE.max; count++) expect(await attempt()).toBe("/login?google=failed");
    expect(await attempt()).toBe("/login?google=busy");
    const logged = vi.mocked(console.error).mock.calls.flat().map(String).join("\n");
    expect(logged).toContain("invalid_grant");
    expect(logged).not.toMatch(/a-token|made-up/);
  });
});

describe("a new account through Google", () => {
  it("is in no wedding, belongs to its person, and has no password anyone could guess", async () => {
    const routes = await googleRoutes();
    expect(await continueWithGoogle(ANA)).toBe("/sign-up/google");
    expect((await call(routes.signUp, "GET")).body).toEqual({
      email: ANA.email,
      username: "ana.pop",
      has_account: false,
      next: "/dashboard",
    });
    const created = await call(routes.signUp, "POST", { body: { username: " Ana " } });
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
    expect((await call(routes.signUp, "POST", { body: { username: "ana2" } })).status).toBe(410);
    cookieJar.clear();
    for (const password of ["none", "", OWN_PASSWORD]) {
      expect(await call(routes.login, "POST", { body: { username: "ana", password } })).toEqual({
        status: 401,
        body: { detail: "Incorrect username or password" },
      });
    }
  });

  it("needs a username nobody has, and lets them try another", async () => {
    const { signUp } = await googleRoutes();
    await createUser(await getDb(), "ana.pop", TEST_USER.password);
    await continueWithGoogle(ANA);
    expect((await call(signUp, "GET")).body.username).toBe("ana.pop2");
    expect(await call(signUp, "POST", { body: { username: "ana.pop" } })).toEqual({
      status: 409,
      body: { detail: "This username is taken. Choose another one." },
    });
    expect((await call(signUp, "POST", { body: { username: "a b" } })).status).toBe(422);
    expect(await links()).toEqual([]);
    expect((await call(signUp, "POST", { body: { username: "ana" } })).status).toBe(200);
  });

  it.each([
    ["Ștefan+nunta@example.com", "stefan.nunta"],
    ["al@example.com", "al2"],
    ["a@example.com", ""],
  ])("suggests a username for %s", async (email, username) => {
    await continueWithGoogle({ ...ANA, email });
    expect((await call((await googleRoutes()).signUp, "GET")).body).toEqual({
      email: email.toLowerCase(),
      username,
      has_account: false,
      next: "/dashboard",
    });
  });

  it("isn't made for a Google account that was linked in the meantime", async () => {
    const { signUp } = await googleRoutes();
    await continueWithGoogle(ANA);
    const waiting = cookieJar.get(GOOGLE_NEW_COOKIE)!;
    await call(signUp, "POST", { body: { username: "ana" } });
    cookieJar.clear();
    cookieJar.set(GOOGLE_NEW_COOKIE, waiting);
    expect((await call(signUp, "POST", { body: { username: "ana2" } })).status).toBe(409);
    // Nothing is left of the second one.
    expect(
      await (await getDb()).selectFrom("users").select("username").where("username", "!=", MASTER_USERNAME).execute(),
    ).toEqual([{ username: "ana" }]);
  });

  it("needs a Google account this server has just seen", async () => {
    const { signUp } = await googleRoutes();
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
      expect(await call(signUp, "POST", { body: { username: "ana" } }), name).toEqual({
        status: 410,
        body: { detail: GOOGLE_EXPIRED },
      });
    }
    cookieJar.set(GOOGLE_NEW_COOKIE, good);
    expect((await call(signUp, "POST", { body: { username: "ana" } })).status).toBe(200);
  });

  it("counts as a sign-up when slowing down many tries from one network", async () => {
    const { signUp } = await googleRoutes();
    await createUser(await getDb(), "taken", TEST_USER.password);
    await continueWithGoogle(ANA);
    const attempt = async (username: string) =>
      (await call(signUp, "POST", { body: { username }, headers: { "x-forwarded-for": "203.0.113.7" } })).status;
    for (let count = 0; count < SIGN_UP_RULE.max; count++) expect(await attempt("taken")).toBe(409);
    expect(await attempt("ana")).toBe(429);
  });
});

describe("signing in with the password to link a new Google account", () => {
  const login = async (password = TEST_USER.password) =>
    call((await googleRoutes()).login, "POST", { body: { username: TEST_USER.username, password, link_google: true } });

  beforeEach(async () => {
    await createUser(await getDb(), TEST_USER.username, TEST_USER.password);
  });

  it("links it, so next time Google is enough", async () => {
    await continueWithGoogle(ANA);
    expect((await login("not the password")).status).toBe(401);
    expect(await links()).toEqual([]);
    expect((await login()).status).toBe(200);
    expect(cookieJar.has(GOOGLE_NEW_COOKIE)).toBe(false);
    cookieJar.clear();
    expect(await continueWithGoogle(ANA)).toBe("/dashboard");
  });

  it("refuses a temporary password, which whoever made it knows too", async () => {
    await setPassword(await getDb(), TEST_USER.username, TEST_USER.password, { expiresAt: Date.now() + 60_000 });
    await continueWithGoogle(ANA);
    expect(await login()).toEqual({
      status: 409,
      body: {
        detail: "This password is a temporary one. Sign in with it, choose your own, then link Google in Settings.",
      },
    });
    expect(await links()).toEqual([]);
    expect(cookieJar.has(SESSION_COOKIE)).toBe(false);
  });

  it("signs nobody in when there is no Google account to link", async () => {
    expect(await login()).toEqual({ status: 410, body: { detail: GOOGLE_EXPIRED } });
    expect(cookieJar.size).toBe(0);
  });

  it("refuses an account that has another one, and a Google account that is somebody else's", async () => {
    await continueWithGoogle(ANA);
    await login();
    cookieJar.clear();
    await continueWithGoogle(DAN);
    expect(await login()).toEqual({
      status: 409,
      body: { detail: "Your account already has another Google account linked. Unlink that one in Settings first." },
    });
    expect(cookieJar.has(SESSION_COOKIE)).toBe(false);

    const waiting = cookieJar.get(GOOGLE_NEW_COOKIE)!;
    await call((await googleRoutes()).signUp, "POST", { body: { username: "dan" } });
    await (await getDb()).deleteFrom("user_identities").where("subject", "=", ANA.sub).execute();
    cookieJar.clear();
    cookieJar.set(GOOGLE_NEW_COOKIE, waiting);
    expect(await login()).toEqual({
      status: 409,
      body: { detail: "This Google account is already linked to another Gather account" },
    });
  });
});

describe("linking from Settings", () => {
  it("asks for the password first, as changing it does", async () => {
    const { link } = await googleRoutes();
    await signIn();
    expect(await askToLink("not the password")).toEqual({
      status: 422,
      body: { detail: "Current password is incorrect" },
    });
    expect(cookieJar.has(GOOGLE_TRIP_COOKIE)).toBe(false);
    expect(await linkFromSettings(ANA)).toBe("/settings?google=linked");
    expect((await call(link, "GET")).body).toEqual({
      available: true,
      confirmed: false,
      email: ANA.email,
      linked: true,
      has_password: true,
    });
    // Once more changes nothing.
    expect(await linkFromSettings(ANA)).toBe("/settings?google=linked");
    expect(await links()).toHaveLength(1);
    cookieJar.clear();
    expect((await call(link, "GET")).status).toBe(401);
  });

  it("works for view-only members and for people in no wedding", async () => {
    const db = await getDb();
    await createUser(db, TEST_USER.username, TEST_USER.password);
    await createUser(db, "nasi", TEST_USER.password, { role: "viewer" });
    await createUser(db, "singur", TEST_USER.password, { role: "viewer" });
    await db
      .deleteFrom("event_members")
      .where("user_id", "in", db.selectFrom("users").select("id").where("username", "=", "singur"))
      .execute();
    for (const [username, account] of [
      ["nasi", ANA],
      ["singur", DAN],
    ] as const) {
      await signInAs(username);
      expect(await linkFromSettings(account), username).toBe("/settings?google=linked");
      expect((await call((await googleRoutes()).link, "DELETE")).status, username).toBe(200);
    }
  });

  it("does nothing when someone else is signed in by the time Google answers", async () => {
    await signIn();
    const { url } = (await askToLink(TEST_USER.password)).body;
    const trip = cookieJar.get(GOOGLE_TRIP_COOKIE)!;
    await createUser(await getDb(), "other", TEST_USER.password);
    await signInAs("other");
    cookieJar.set(GOOGLE_TRIP_COOKIE, trip);
    expect(await comeBack(new URL(url).searchParams, ANA)).toBe("/settings?google=failed");
    // Nor when nobody is.
    cookieJar.clear();
    cookieJar.set(GOOGLE_TRIP_COOKIE, trip);
    expect(await comeBack(new URL(url).searchParams, ANA)).toBe("/settings?google=failed");
    expect(await links()).toEqual([]);
  });

  it("refuses a Google account that opens another account", async () => {
    const { id } = await signUpWithGoogle("ana");
    cookieJar.clear();
    await signIn();
    expect(await linkFromSettings(ANA)).toBe("/settings?google=taken");
    expect(await links()).toEqual([{ user_id: id, subject: ANA.sub }]);
  });

  it("can be undone only by someone who can still sign in with a password", async () => {
    const routes = await googleRoutes();
    await signUpWithGoogle("ana");
    expect((await call(routes.link, "GET")).body).toMatchObject({ has_password: false });
    expect(await call(routes.link, "DELETE")).toEqual({
      status: 409,
      body: { detail: "Choose a password first, so you can still sign in" },
    });
    expect((await askToLink("none")).status).toBe(422);

    expect(await confirmWithGoogle(ANA)).toBe("/settings?google=confirmed");
    expect((await call(routes.password, "PUT", { body: { new_password: OWN_PASSWORD } })).status).toBe(200);
    // From now on it is a password like any other.
    expect((await call(routes.password, "PUT", { body: { new_password: "another password" } })).status).toBe(422);
    expect((await call(routes.link, "DELETE")).status).toBe(200);
    expect((await call(routes.link, "GET")).body).toEqual({
      available: true,
      confirmed: false,
      email: ANA.email,
      linked: false,
      has_password: true,
    });
    cookieJar.clear();
    expect(await continueWithGoogle(ANA)).toBe("/sign-up/google");
    await signInAs("ana", OWN_PASSWORD);
  });
});

describe("choosing the first password of an account made with Google", () => {
  const choose = async () => call((await googleRoutes()).password, "PUT", { body: { new_password: OWN_PASSWORD } });
  const REFUSED = { status: 409, body: { detail: "Confirm with Google that it's you, then choose a password" } };

  it("takes more than a browser left signed in", async () => {
    const { link } = await googleRoutes();
    await signUpWithGoogle("ana");
    expect(await choose()).toEqual(REFUSED);
    // Someone else's Google account doesn't do.
    expect(await confirmWithGoogle(DAN)).toBe("/settings?google=other");
    expect(await choose()).toEqual(REFUSED);

    expect(await confirmWithGoogle(ANA)).toBe("/settings?google=confirmed");
    expect((await call(link, "GET")).body).toMatchObject({ confirmed: true, has_password: false });
    expect((await choose()).status).toBe(200);
    // Used up.
    expect((await call(link, "GET")).body).toMatchObject({ confirmed: false, has_password: true });
  });

  it("doesn't go by what another person confirmed in this browser, nor by an old confirmation", async () => {
    const { id } = await signUpWithGoogle("ana");
    await confirmWithGoogle(ANA);
    const confirmed = cookieJar.get(GOOGLE_CONFIRMED_COOKIE)!;
    cookieJar.clear();
    await signUpWithGoogle("dan", DAN);
    cookieJar.set(GOOGLE_CONFIRMED_COOKIE, confirmed);
    expect(await choose()).toEqual(REFUSED);

    cookieJar.clear();
    await continueWithGoogle(ANA);
    cookieJar.set(GOOGLE_CONFIRMED_COOKIE, seal(GOOGLE_CONFIRMED_COOKIE, { userId: id }, -1));
    expect(await choose()).toEqual(REFUSED);
  });

  it("can't be confirmed for somebody else by whoever signs in meanwhile", async () => {
    await signUpWithGoogle("ana");
    const { url } = (await call((await googleRoutes()).confirm, "POST")).body;
    const trip = cookieJar.get(GOOGLE_TRIP_COOKIE)!;
    await signIn();
    cookieJar.set(GOOGLE_TRIP_COOKIE, trip);
    expect(await comeBack(new URL(url).searchParams, ANA)).toBe("/settings?google=failed");
    expect(cookieJar.has(GOOGLE_CONFIRMED_COOKIE)).toBe(false);
  });
});

describe("a password reset", () => {
  /** The tester's account with Google linked, and what the link opens after `change`. */
  async function googleAfter(change: () => Promise<unknown>): Promise<string> {
    await linkFromSettings(ANA);
    await change();
    cookieJar.clear();
    return continueWithGoogle(ANA);
  }

  it("by someone else unlinks Google too, whoever makes it", async () => {
    const db = await getDb();
    const memberReset = (await import("@/app/api/v1/members/[id]/password/route")) as Routes;
    const accountReset = (await import("@/app/api/v1/accounts/[id]/password/route")) as Routes;
    await signIn();
    const nasi = await createUser(db, "nasi", TEST_USER.password, { role: "viewer" });
    const at = { params: { id: String(nasi.id) } };
    await setMaster(db, TEST_USER.username);
    const reset = {
      "the master account, on Members": async () => {
        await signInAs(TEST_USER.username);
        expect((await call(memberReset, "POST", at)).status).toBe(200);
      },
      "the master account, on All accounts": async () => {
        await signInAs(TEST_USER.username);
        expect((await call(accountReset, "POST", at)).status).toBe(200);
      },
      // What pnpm user:passwd does.
      script: () => setPassword(db, "nasi", TEST_USER.password),
    };
    for (const [who, change] of Object.entries(reset)) {
      await setPassword(db, "nasi", TEST_USER.password);
      await signInAs("nasi");
      expect(await googleAfter(change), who).toBe("/sign-up/google");
      expect(await links(), who).toEqual([]);
    }
  });

  it("of one's own keeps it", async () => {
    const { password } = await googleRoutes();
    await signIn();
    expect(
      await googleAfter(async () => {
        expect(
          (await call(password, "PUT", { body: { current_password: TEST_USER.password, new_password: OWN_PASSWORD } }))
            .status,
        ).toBe(200);
      }),
    ).toBe("/dashboard");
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
    const { login, logout } = await googleRoutes();
    expect((await call(login, "POST", { body: TEST_USER })).status).toBe(200);
    expect(cookieJar.has(GOOGLE_NEW_COOKIE), "signing in").toBe(false);

    cookieJar.set(GOOGLE_NEW_COOKIE, waiting);
    cookieJar.set(GOOGLE_CONFIRMED_COOKIE, "anything");
    await call(logout, "POST");
    expect(cookieJar.size, "signing out").toBe(0);

    cookieJar.set(GOOGLE_NEW_COOKIE, waiting);
    expect(await continueWithGoogle(DAN)).toBe("/dashboard");
    expect(cookieJar.has(GOOGLE_NEW_COOKIE), "a Google account that has one").toBe(false);
  });
});

describe("the links", () => {
  it("go with a deleted account, so the Google account can start again", async () => {
    await signUpWithGoogle("ana");
    await deleteUser(await getDb(), "ana");
    expect(await links()).toEqual([]);
    cookieJar.clear();
    expect(await continueWithGoogle(ANA)).toBe("/sign-up/google");
  });

  it("are part of a backup", async () => {
    await signUpWithGoogle("ana");
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), "gather-google-"));
    const backup = createDb({ dialect: "sqlite", location: path.join(folder, "backup.db") });
    try {
      await migrateToLatest(backup, "sqlite");
      await copyAllData(await getDb(), backup, "sqlite");
      expect(await backup.selectFrom("user_identities").select(["user_id", "subject"]).execute()).toEqual(
        await links(),
      );
    } finally {
      await backup.destroy();
      fs.rmSync(folder, { recursive: true, force: true });
    }
  });
});

it.each([
  ["/guests?side=bride#top", "/guests?side=bride#top"],
  [null, "/dashboard"],
  ["guests", "/dashboard"],
  ["https://evil.example/", "/dashboard"],
  ["//evil.example/", "/dashboard"],
  ["/\\evil.example/", "/dashboard"],
  ["/\t/evil.example/", "/dashboard"],
  ["/..//evil.example/", "/dashboard"],
])("after signing in, %j leads to %s", (next, path) => {
  expect(pathAfterSignIn(next)).toBe(path);
});
