import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";

import { SESSION_COOKIE } from "@/server/auth/cookie";
import { hashPassword, verifyPassword } from "@/server/auth/password";
import { MAX_FAILED_LOGINS } from "@/server/auth/check-password";
import { createUser } from "@/server/auth/new-accounts";
import { setPassword } from "@/server/auth/change-password";
import { getDb } from "@/server/db";
import { config as proxyConfig, proxy } from "@/proxy";

import { TEST_EVENT_ID, TEST_USER, call, cookieJar, signIn, type Routes } from "./helpers";

const routes = async () => ({
  login: (await import("@/app/api/auth/login/route")) as Routes,
  logout: (await import("@/app/api/auth/logout/route")) as Routes,
  me: (await import("@/app/api/auth/me/route")) as Routes,
  password: (await import("@/app/api/auth/password/route")) as Routes,
  guests: (await import("@/app/api/v1/guests/route")) as Routes,
  health: (await import("@/app/api/health/route")) as Routes,
});

describe("password hashing", () => {
  it("stores salted scrypt hashes, not passwords", async () => {
    const first = await hashPassword("correct horse battery");
    const second = await hashPassword("correct horse battery");
    expect(first).toMatch(/^scrypt\$32768\$8\$1\$/);
    expect(first).not.toContain("correct horse");
    expect(first).not.toBe(second);
    expect(await verifyPassword("correct horse battery", first)).toBe(true);
    expect(await verifyPassword("correct horse batterY", first)).toBe(false);
    expect(await verifyPassword("anything", "garbage")).toBe(false);
  });

  it("rejects short passwords and odd usernames", async () => {
    const db = await getDb();
    await expect(createUser(db, "anna", "short")).rejects.toThrow();
    await expect(createUser(db, "an na", "long enough password")).rejects.toThrow();
    await expect(createUser(db, "Anna", "long enough password")).resolves.toMatchObject({ username: "anna" });
    await expect(createUser(db, "ANNA", "long enough password")).rejects.toThrow(/already exists/);
  });
});

describe("sessions", () => {
  it("protects the API until signed in", async () => {
    const r = await routes();
    expect((await call(r.guests, "GET")).status).toBe(401);
    expect((await call(r.me, "GET")).status).toBe(401);
    expect((await call(r.health, "GET")).status).toBe(200);

    await signIn();
    const token = cookieJar.get(SESSION_COOKIE);
    expect(token).toBeTruthy();
    expect((await call(r.me, "GET")).body).toEqual({
      id: expect.any(Number),
      username: TEST_USER.username,
      email: null,
      role: "admin",
      receipts: "manage",
      wedding: { id: TEST_EVENT_ID, name: "Nunta" },
      weddings: 1,
    });
    expect((await call(r.guests, "GET")).status).toBe(200);

    // Only a hash of the token is stored.
    const stored = await (await getDb()).selectFrom("sessions").select("id").execute();
    expect(stored).toHaveLength(1);
    expect(stored[0].id).not.toBe(token);
  });

  it("signs out and invalidates the session server-side", async () => {
    const r = await routes();
    await signIn();
    const token = cookieJar.get(SESSION_COOKIE)!;
    expect((await call(r.logout, "POST")).status).toBe(200);
    expect(cookieJar.has(SESSION_COOKIE)).toBe(false);

    // Replaying the old cookie no longer works.
    cookieJar.set(SESSION_COOKIE, token);
    expect((await call(r.guests, "GET")).status).toBe(401);
  });

  it("ends every session when the password changes", async () => {
    const r = await routes();
    await signIn();
    await setPassword(await getDb(), TEST_USER.username, "a brand new password");
    expect((await call(r.guests, "GET")).status).toBe(401);
    expect((await call(r.login, "POST", { body: TEST_USER })).status).toBe(401);
    expect((await call(r.login, "POST", { body: { ...TEST_USER, password: "a brand new password" } })).status).toBe(
      200,
    );
  });
});

describe("login", () => {
  it("gives the same answer for unknown users and wrong passwords", async () => {
    const r = await routes();
    await createUser(await getDb(), TEST_USER.username, TEST_USER.password);
    const wrongPassword = await call(r.login, "POST", { body: { ...TEST_USER, password: "nope nope nope" } });
    const unknownUser = await call(r.login, "POST", { body: { username: "nobody", password: "nope nope nope" } });
    expect(wrongPassword).toEqual({ status: 401, body: { detail: "Incorrect username or password" } });
    expect(unknownUser).toEqual(wrongPassword);
    expect(cookieJar.size).toBe(0);
  });

  it("locks the account after repeated failures", async () => {
    const r = await routes();
    await createUser(await getDb(), TEST_USER.username, TEST_USER.password);
    for (let attempt = 0; attempt < MAX_FAILED_LOGINS; attempt++) {
      expect((await call(r.login, "POST", { body: { ...TEST_USER, password: "wrong password" } })).status).toBe(401);
    }
    // Even the right password is refused while locked.
    const locked = await call(r.login, "POST", { body: TEST_USER });
    expect(locked.status).toBe(429);
    expect(locked.body.detail).toMatch(/Try again in 15 minutes/);

    // Resetting the password unlocks the account.
    await setPassword(await getDb(), TEST_USER.username, TEST_USER.password);
    expect((await call(r.login, "POST", { body: TEST_USER })).status).toBe(200);
  });

  it("accepts usernames case-insensitively", async () => {
    const r = await routes();
    await createUser(await getDb(), TEST_USER.username, TEST_USER.password);
    expect((await call(r.login, "POST", { body: { ...TEST_USER, username: "  TESTER " } })).status).toBe(200);
  });
});

describe("changing your own password", () => {
  const NEW_PASSWORD = "a brand new password";
  const change = async (current_password: string, new_password: string) =>
    call((await routes()).password, "PUT", { body: { current_password, new_password } });

  it("keeps this browser signed in and signs the others out", async () => {
    const r = await routes();
    await signIn();
    const otherDevice = cookieJar.get(SESSION_COOKIE)!;
    await call(r.login, "POST", { body: TEST_USER });
    const before = cookieJar.get(SESSION_COOKIE)!;

    expect(await change(TEST_USER.password, NEW_PASSWORD)).toEqual({ status: 200, body: { ok: true } });
    expect((await call(r.me, "GET")).body.username).toBe(TEST_USER.username);
    const now = cookieJar.get(SESSION_COOKIE)!;
    expect(now).not.toBe(before);
    for (const old of [otherDevice, before]) {
      cookieJar.set(SESSION_COOKIE, old);
      expect((await call(r.me, "GET")).status).toBe(401);
    }

    expect((await call(r.login, "POST", { body: TEST_USER })).status).toBe(401);
    expect((await call(r.login, "POST", { body: { ...TEST_USER, password: NEW_PASSWORD } })).status).toBe(200);
  });

  it("needs a session", async () => {
    await createUser(await getDb(), TEST_USER.username, TEST_USER.password);
    expect((await change(TEST_USER.password, NEW_PASSWORD)).status).toBe(401);
  });

  it("refuses a short or unchanged password, and leaves the old one working", async () => {
    const r = await routes();
    await signIn();
    expect((await change(TEST_USER.password, "short")).status).toBe(422);
    expect(await change(TEST_USER.password, TEST_USER.password)).toEqual({
      status: 422,
      body: { detail: "The new password must be different from the current one" },
    });
    expect((await call(r.login, "POST", { body: TEST_USER })).status).toBe(200);
  });

  it("refuses a wrong current password without signing out, then locks like the sign-in page", async () => {
    const r = await routes();
    await signIn();
    for (let attempt = 0; attempt < MAX_FAILED_LOGINS; attempt++) {
      expect(await change("wrong password", NEW_PASSWORD)).toEqual({
        status: 422,
        body: { detail: "Current password is incorrect" },
      });
    }
    expect((await change(TEST_USER.password, NEW_PASSWORD)).status).toBe(429);
    expect((await call(r.me, "GET")).status).toBe(200);
  });

  it("works for a view-only account, and only for its own password", async () => {
    const r = await routes();
    await createUser(await getDb(), "anna", "the password of anna");
    await createUser(await getDb(), "nasii", "godparents password", { role: "viewer" });
    await call(r.login, "POST", { body: { username: "nasii", password: "godparents password" } });
    expect((await change("godparents password", NEW_PASSWORD)).status).toBe(200);
    expect((await call(r.me, "GET")).body).toMatchObject({ username: "nasii", role: "viewer" });
    expect((await call(r.login, "POST", { body: { username: "anna", password: "the password of anna" } })).status).toBe(
      200,
    );
  });
});

describe("proxy", () => {
  const request = (path: string, withCookie = false) =>
    new NextRequest(
      `http://test.local${path}`,
      withCookie ? { headers: { cookie: `${SESSION_COOKIE}=x` } } : undefined,
    );

  it("sends signed-out visitors to the login page", () => {
    const page = proxy(request("/guests?x=1"));
    expect(page.status).toBe(307);
    expect(page.headers.get("location")).toBe("http://test.local/login?next=%2Fguests%3Fx%3D1");
    expect(proxy(request("/api/v1/guests")).status).toBe(401);
  });

  it("lets through public paths and visitors with a session cookie", () => {
    for (const path of ["/", "/en", "/demo", "/demo/guests", "/login", "/privacy", "/api/auth/login", "/api/health"]) {
      expect(proxy(request(path)).headers.get("x-middleware-next")).toBe("1");
    }
    expect(proxy(request("/guests", true)).headers.get("x-middleware-next")).toBe("1");
    expect(proxy(request("/demonstration")).status).toBe(307);
  });

  it("takes signed-in visitors from the home page to their wedding", () => {
    expect(proxy(request("/", true)).headers.get("location")).toBe("http://test.local/dashboard");
    expect(proxy(request("/en", true)).headers.get("x-middleware-next")).toBe("1");
  });

  it("skips the browser tab icons, and what search engines and link previews read", () => {
    const matcher = new RegExp(`^${proxyConfig.matcher[0]}$`);
    for (const path of [
      "/favicon.ico",
      "/icon.svg",
      "/apple-icon.png",
      "/app-icons/icon-192.png",
      "/manifest.webmanifest",
      "/sw.js",
      "/robots.txt",
      "/sitemap.xml",
      "/link-preview.jpg",
      "/link-preview-en.jpg",
      "/home/guests-ro-green-light-wide.webp",
      "/link-preview-invitation.jpg",
    ])
      expect(matcher.test(path)).toBe(false);
    for (const path of ["/", "/guests", "/rsvp/abc", "/api/v1/guests"]) expect(matcher.test(path)).toBe(true);
  });
});
