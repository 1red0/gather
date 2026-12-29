/** Sign in with Google: the trip there and back. Google itself is made up here. */
import { createHash } from "node:crypto";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SESSION_COOKIE } from "@/server/auth/cookie";
import { LOGIN_RULE } from "@/server/auth/throttle";
import { createUser } from "@/server/auth/new-accounts";
import { deleteUser } from "@/server/auth/master";
import { getDb } from "@/server/db";
import { copyAllData } from "@/server/db/copy";
import { pathAfterSignIn } from "@/shared/domain/paths";
import { proxy } from "@/proxy";
import { itemAt } from "@/shared/item-at";
import {
  ANA,
  CLIENT_ID,
  claimsFor,
  continueWithGoogle,
  googleSays,
  linkFromSettings,
  setUpGoogle,
  signUpWithGoogle,
  start,
  visit,
} from "../support/google";
import { call, cookieJar } from "../support/api";
import { TEST_USER, signIn } from "../support/accounts";
import { withBackup } from "../support/databases";
import { me, links } from "./google";

beforeEach(setUpGoogle);

describe("going to Google", () => {
  it("asks who they are, with a state, a nonce and a code challenge this browser keeps", async () => {
    const url = new URL(await visit("googleStart", "", { host: "gather.example", "x-forwarded-proto": "https" }));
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
    await visit("googleCallback", new URLSearchParams({ state: last.get("state")!, code: "a-code" }));
    expect(sent).toHaveLength(1);
    expect(itemAt(sent, 0).get("code")).toBe("a-code");
    expect(createHash("sha256").update(itemAt(sent, 0).get("code_verifier")!).digest("base64url")).toBe(
      last.get("code_challenge"),
    );
  });

  it("goes nowhere when the server has no Google client", async () => {
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "");
    expect(await visit("googleStart")).toBe("/login?google=failed");
    expect(await visit("googleCallback", "state=a&code=b")).toBe("/login?google=failed");
    expect((await call("googleSignUp", "GET")).status).toBe(404);
    await signIn();
    expect((await call("googleLink", "GET")).body).toEqual({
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
    const asked = await start();
    const answer = new URLSearchParams({ state: asked.get("state")!, code: "a-code" });
    const sent = googleSays(claimsFor(asked, ANA));

    expect(await visit("googleCallback", "state=somebody-elses&code=a-code")).toBe("/login?google=failed");
    // That ended the trip: the right answer is too late.
    expect(await visit("googleCallback", answer)).toBe("/login?google=failed");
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
      await visit("googleCallback", new URLSearchParams({ state: asked.get("state")!, error: "access_denied" })),
    ).toBe("/login?google=cancelled");
  });

  it("leads to an invitation however they sign in, also with no wedding or after a failure", async () => {
    const invitation = "/invite/abc";
    const asked = await start(invitation);
    expect(
      await visit("googleCallback", new URLSearchParams({ state: asked.get("state")!, error: "access_denied" })),
    ).toBe("/login?google=cancelled&next=%2Finvite%2Fabc");

    expect(await continueWithGoogle(ANA, invitation)).toBe("/sign-up/google");
    expect((await call("googleSignUp", "GET")).body).toMatchObject({ next: invitation });
    expect((await call("googleSignUp", "POST", { body: { username: "ana" } })).body).toMatchObject({
      username: "ana",
      next: invitation,
    });
    // In no wedding yet: only an invitation doesn't wait for one.
    expect(await continueWithGoogle(ANA, invitation)).toBe(invitation);
    expect(await continueWithGoogle(ANA, "/guests")).toBe("/weddings");
  });

  it("slows down failures from one network, and never logs what Google answered", async () => {
    const reported = vi.spyOn(console, "error");
    const attempt = async () => {
      const asked = await start();
      vi.stubGlobal("fetch", async () =>
        Response.json({ error: "invalid_grant", id_token: "a-token" }, { status: 400 }),
      );
      return visit("googleCallback", new URLSearchParams({ state: asked.get("state")!, code: "made-up" }), {
        "x-forwarded-for": "203.0.113.7",
      });
    };
    for (let count = 0; count < LOGIN_RULE.max; count++) expect(await attempt()).toBe("/login?google=failed");
    expect(await attempt()).toBe("/login?google=busy");
    const logged = reported.mock.calls.flat().map(String).join("\n");
    expect(logged).toContain("invalid_grant");
    expect(logged).not.toMatch(/a-token|made-up/);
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
    await withBackup(async (backup) => {
      await copyAllData(await getDb(), backup, "sqlite");
      expect(await backup.selectFrom("user_identities").select(["user_id", "subject"]).execute()).toEqual(
        await links(),
      );
    });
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
