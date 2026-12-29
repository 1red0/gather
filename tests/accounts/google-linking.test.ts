/** Linking a Google account to one that exists, and taking it off. */
import { beforeEach, describe, expect, it } from "vitest";
import { GOOGLE_NEW_COOKIE, GOOGLE_TRIP_COOKIE, SESSION_COOKIE } from "@/server/auth/cookie";
import { GOOGLE_EXPIRED } from "@/server/auth/google";
import { createUser } from "@/server/auth/new-accounts";
import { setPassword } from "@/server/auth/change-password";
import { getDb } from "@/server/db";
import {
  ANA,
  DAN,
  OWN_PASSWORD,
  askToLink,
  comeBack,
  confirmWithGoogle,
  continueWithGoogle,
  linkFromSettings,
  setUpGoogle,
  signUpWithGoogle,
} from "../support/google";
import { call, cookieJar } from "../support/api";
import { TEST_USER, signIn, signInAs } from "../support/accounts";
import { links } from "./google";

beforeEach(setUpGoogle);

describe("signing in with the password to link a new Google account", () => {
  const login = async (password = TEST_USER.password) =>
    call("login", "POST", { body: { username: TEST_USER.username, password, link_google: true } });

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
    await call("googleSignUp", "POST", { body: { username: "dan" } });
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
    await signIn();
    expect(await askToLink("not the password")).toEqual({
      status: 422,
      body: { detail: "Current password is incorrect" },
    });
    expect(cookieJar.has(GOOGLE_TRIP_COOKIE)).toBe(false);
    expect(await linkFromSettings(ANA)).toBe("/settings?google=linked");
    expect((await call("googleLink", "GET")).body).toEqual({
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
    expect((await call("googleLink", "GET")).status).toBe(401);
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
      expect((await call("googleLink", "DELETE")).status, username).toBe(200);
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
    await signUpWithGoogle("ana");
    expect((await call("googleLink", "GET")).body).toMatchObject({ has_password: false });
    expect(await call("googleLink", "DELETE")).toEqual({
      status: 409,
      body: { detail: "Choose a password first, so you can still sign in" },
    });
    expect((await askToLink("none")).status).toBe(422);

    expect(await confirmWithGoogle(ANA)).toBe("/settings?google=confirmed");
    expect((await call("password", "PUT", { body: { new_password: OWN_PASSWORD } })).status).toBe(200);
    // From now on it is a password like any other.
    expect((await call("password", "PUT", { body: { new_password: "another password" } })).status).toBe(422);
    expect((await call("googleLink", "DELETE")).status).toBe(200);
    expect((await call("googleLink", "GET")).body).toEqual({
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
