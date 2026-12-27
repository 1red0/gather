/** Open sign-up: what a new account may do, and what other people's weddings can't do to it. */
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";

import { SIGN_UP_RULE } from "@/lib/auth/throttle";
import { getDb } from "@/lib/db";
import { proxy } from "@/proxy";

import { MASTER_USERNAME, TEST_USER, call, cookieJar, signIn, signInAs, type Routes } from "./helpers";

const r = async () => ({
  signUp: (await import("@/app/api/auth/sign-up/route")) as Routes,
  me: (await import("@/app/api/auth/me/route")) as Routes,
  guests: (await import("@/app/api/v1/guests/route")) as Routes,
  weddings: (await import("@/app/api/v1/weddings/route")) as Routes,
  members: (await import("@/app/api/v1/members/route")) as Routes,
  member: (await import("@/app/api/v1/members/[id]/route")) as Routes,
  reset: (await import("@/app/api/v1/members/[id]/password/route")) as Routes,
});

const ANA = { username: "ana", email: "ana@example.com", password: "a password of my own" };

async function signUp(body: object = ANA, headers?: Record<string, string>) {
  return call((await r()).signUp, "POST", { body, headers });
}

describe("signing up", () => {
  it("signs the new account in, with no wedding and nobody else's data", async () => {
    const routes = await r();
    await signIn();
    cookieJar.clear();

    expect(await signUp({ ...ANA, username: " Ana " })).toEqual({ status: 200, body: { id: expect.any(Number), username: "ana" } });
    expect((await call(routes.me, "GET")).body).toMatchObject({ username: "ana", wedding: null, weddings: 0 });
    expect((await call(routes.weddings, "GET")).body).toEqual([]);
    expect((await call(routes.guests, "GET")).status).toBe(403);

    expect((await call(routes.weddings, "POST", { body: { name: "Ana și Radu" } })).status).toBe(200);
    expect((await call(routes.me, "GET")).body).toMatchObject({ role: "admin", wedding: { name: "Ana și Radu" }, weddings: 1 });
    expect((await call(routes.guests, "GET")).status).toBe(200);

    expect(await signInAs(ANA.username, ANA.password)).toMatchObject({ username: "ana", weddings: 1 });
  });

  it("refuses a taken username, whatever its case, and keeps that account's password", async () => {
    await signUp();
    cookieJar.clear();
    expect(await signUp({ username: "ANA", email: "another@example.com", password: "somebody else's password" })).toEqual({ status: 409, body: { detail: "This username is taken. Choose another one." } });
    expect(cookieJar.size).toBe(0);
    await signInAs(ANA.username, ANA.password);
  });

  it("refuses odd usernames, short passwords and unknown fields", async () => {
    expect(await signUp({ username: "ana maria", email: "ana", password: "short" })).toEqual({ status: 422, body: { detail: "Username must be 3-64 characters: letters, digits, dot, dash or underscore" } });
    expect(await signUp({ ...ANA, email: "ana@", password: "short" })).toEqual({ status: 422, body: { detail: "Enter a valid email address" } });
    expect((await signUp({ username: ANA.username, password: ANA.password })).status).toBe(422);
    expect((await signUp({ ...ANA, password: "short" })).status).toBe(422);
    expect((await signUp({ ...ANA, role: "admin" })).status).toBe(422);
    expect(await (await getDb()).selectFrom("users").select("id").where("username", "!=", MASTER_USERNAME).execute()).toEqual([]);
  });

  it("slows down many tries from one network", async () => {
    const from = (address: string) => ({ "x-forwarded-for": address });
    await signUp(ANA);
    for (let attempt = 0; attempt < SIGN_UP_RULE.max; attempt++) expect((await signUp(ANA, from("203.0.113.7"))).status).toBe(409);
    expect((await signUp({ ...ANA, username: "irina", email: "irina@example.com" }, from("203.0.113.7"))).status).toBe(429);
    expect((await signUp({ ...ANA, username: "irina", email: "irina@example.com" }, from("203.0.113.8"))).status).toBe(200);
  });

  it("opens the page without a session", () => {
    for (const path of ["/sign-up", "/api/auth/sign-up"]) {
      expect(proxy(new NextRequest(`http://test.local${path}`)).headers.get("x-middleware-next"), path).toBe("1");
    }
  });
});

describe("an account someone made themselves", () => {
  it("stays theirs when a wedding they were added to resets or removes them", async () => {
    const routes = await r();
    const { id } = (await signUp()).body;
    cookieJar.clear();
    await signIn();
    const added = await call(routes.members, "POST", { body: { username: "ana", role: "viewer", receipts: "none", existing_account: true } });
    expect(added.status).toBe(200);

    // This wedding is the only one they are in, and its admin still has no say over the account.
    const target = { params: { id: String(id) } };
    expect(await call(routes.reset, "POST", target)).toEqual({ status: 409, body: { detail: "They made this account themselves, so you can't replace its password" } });
    expect((await call(routes.member, "DELETE", target)).status).toBe(200);
    expect(await signInAs(ANA.username, ANA.password)).toMatchObject({ weddings: 0 });
  });

  it("isn't deleted by the person they handed their wedding to", async () => {
    const routes = await r();
    const owner = (await import("@/app/api/v1/members/[id]/owner/route")) as Routes;
    await signIn();
    cookieJar.clear();
    const { id } = (await signUp()).body;
    await call(routes.weddings, "POST", { body: { name: "Ana și Radu" } });
    const added = await call(routes.members, "POST", { body: { username: TEST_USER.username, role: "editor", receipts: "none", existing_account: true } });
    expect((await call(owner, "POST", { params: { id: String(added.body.member.id) } })).status).toBe(200);

    await signInAs(TEST_USER.username);
    const open = (await import("@/app/api/v1/weddings/[id]/open/route")) as Routes;
    const theirs = (await call(routes.weddings, "GET")).body.find((wedding: { name: string }) => wedding.name === "Ana și Radu");
    await call(open, "POST", { params: { id: String(theirs.id) } });
    expect((await call(routes.member, "DELETE", { params: { id: String(id) } })).status).toBe(200);
    expect(await signInAs(ANA.username, ANA.password)).toMatchObject({ weddings: 0 });
  });
});
