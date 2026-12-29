/** Passwords of accounts that sign in with Google. */
import { beforeEach, describe, expect, it } from "vitest";
import { GOOGLE_CONFIRMED_COOKIE, GOOGLE_TRIP_COOKIE } from "@/server/auth/cookie";
import { seal } from "@/server/auth/google";
import { createUser } from "@/server/auth/new-accounts";
import { setMaster } from "@/server/auth/master";
import { setPassword } from "@/server/auth/change-password";
import { getDb } from "@/server/db";
import {
  ANA,
  DAN,
  OWN_PASSWORD,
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

describe("choosing the first password of an account made with Google", () => {
  const choose = async () => call("password", "PUT", { body: { new_password: OWN_PASSWORD } });
  const REFUSED = { status: 409, body: { detail: "Confirm with Google that it's you, then choose a password" } };

  it("takes more than a browser left signed in", async () => {
    await signUpWithGoogle("ana");
    expect(await choose()).toEqual(REFUSED);
    // Someone else's Google account doesn't do.
    expect(await confirmWithGoogle(DAN)).toBe("/settings?google=other");
    expect(await choose()).toEqual(REFUSED);

    expect(await confirmWithGoogle(ANA)).toBe("/settings?google=confirmed");
    expect((await call("googleLink", "GET")).body).toMatchObject({ confirmed: true, has_password: false });
    expect((await choose()).status).toBe(200);
    // Used up.
    expect((await call("googleLink", "GET")).body).toMatchObject({ confirmed: false, has_password: true });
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
    const { url } = (await call("googleConfirm", "POST")).body;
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
    await signIn();
    const nasi = await createUser(db, "nasi", TEST_USER.password, { role: "viewer" });
    const at = { params: { id: String(nasi.id) } };
    await setMaster(db, TEST_USER.username);
    const reset = {
      "the master account, on Members": async () => {
        await signInAs(TEST_USER.username);
        expect((await call("memberPassword", "POST", at)).status).toBe(200);
      },
      "the master account, on All accounts": async () => {
        await signInAs(TEST_USER.username);
        expect((await call("accountPassword", "POST", at)).status).toBe(200);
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
    await signIn();
    expect(
      await googleAfter(async () => {
        expect(
          (
            await call("password", "PUT", {
              body: { current_password: TEST_USER.password, new_password: OWN_PASSWORD },
            })
          ).status,
        ).toBe(200);
      }),
    ).toBe("/dashboard");
  });
});
