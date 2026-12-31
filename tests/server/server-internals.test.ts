/**
 * Server plumbing: error responses, request parsing, database selection,
 * session expiry and renewal, and the account commands.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { SESSION_TTL_MS, createSession, getSessionUser, requireUser } from "@/server/auth/session";
import { createUser } from "@/server/auth/new-accounts";
import { deleteUser } from "@/server/auth/master";
import { listUsers } from "@/server/auth/memberships";
import { setPassword } from "@/server/auth/change-password";
import { authenticate } from "@/server/auth/check-password";
import { getDb, getDialect } from "@/server/db";
import { describeDatabase, resolveDatabaseConfig } from "@/server/db/config";
import {
  HttpError,
  definedFields,
  errorResponse,
  parseEnum,
  parseId,
  parsePagination,
  readJson,
  respond,
  respondWith,
} from "@/server/http";

import { cookieJar } from "../support/api";
import { TEST_EVENT_ID, signIn } from "../support/accounts";

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("error responses", () => {
  async function detail(error: unknown) {
    const response = errorResponse(error);
    return { status: response.status, detail: ((await response.json()) as { detail: string }).detail };
  }

  it("map each kind of error to a status and message", async () => {
    expect(await detail(new HttpError(418, "Teapot"))).toEqual({ status: 418, detail: "Teapot" });

    const zod = z
      .strictObject({ name: z.string(), nested: z.object({ n: z.number() }) })
      .safeParse({ nested: { n: "x" } });
    expect(await detail(zod.error)).toEqual({
      status: 422,
      detail:
        "name: Invalid input: expected string, received undefined; nested.n: Invalid input: expected number, received string",
    });
    expect((await detail(z.string().safeParse(1).error)).detail).toBe(
      "Invalid input: expected string, received number",
    );

    for (const code of ["23505", "SQLITE_CONSTRAINT_UNIQUE"]) {
      expect(await detail({ code })).toEqual({ status: 409, detail: "This change conflicts with an existing record" });
    }
    for (const code of ["23503", "SQLITE_CONSTRAINT_FOREIGNKEY"]) {
      expect(await detail({ code })).toEqual({ status: 422, detail: "A referenced record does not exist" });
    }

    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await detail(new Error("boom"))).toEqual({ status: 500, detail: "Internal server error" });
    expect(log).toHaveBeenCalled();
  });

  it("add the server time, even to responses with fixed headers", async () => {
    const response = await respond(async () => ({ ok: true }), { public: true });
    expect(response.headers.get("Server-Timing")).toMatch(/^app;desc="Server";dur=\d+\.\d$/);

    const redirect = await respondWith(async () => Response.redirect("http://test.local/elsewhere"), { public: true });
    expect(redirect.status).toBe(302);
  });

  it("require a session unless the route is public", async () => {
    const response = await respond(async () => "secret");
    expect(response.status).toBe(401);
  });
});

describe("request parsing", () => {
  it("parses ids, enums, pagination and JSON bodies", async () => {
    expect(parseId("42")).toBe(42);
    expect(() => parseId("4.2", "table_id")).toThrow("table_id must be a positive integer");
    expect(parseEnum("yes", ["yes", "no"] as const, "status")).toBe("yes");
    expect(() => parseEnum("maybe", ["yes", "no"] as const, "status")).toThrow("status must be one of: yes, no");

    const page = (query: string) => parsePagination(new Request(`http://test.local/api?${query}`));
    expect(page("")).toEqual({ offset: 0, limit: 25 });
    expect(page("offset=5&limit=1000")).toEqual({ offset: 5, limit: 1000 });
    expect(() => page("limit=0")).toThrow(HttpError);
    expect(() => page("offset=-1")).toThrow(/offset/);

    const schema = z.object({ name: z.string() });
    const post = (body: string) => new Request("http://test.local/api", { method: "POST", body });
    await expect(readJson(post('{"name":"Ana"}'), schema)).resolves.toEqual({ name: "Ana" });
    await expect(readJson(post("{"), schema)).rejects.toThrow("Request body must be valid JSON");
    await expect(readJson(post("{}"), schema)).rejects.toBeInstanceOf(z.ZodError);

    expect(definedFields({ a: 1, b: undefined, c: null })).toEqual({ a: 1, c: null });
  });
});

describe("database selection", () => {
  const env = (vars: Record<string, string>) => vars as unknown as NodeJS.ProcessEnv;

  it("picks PostgreSQL or a SQLite file from the environment", () => {
    expect(resolveDatabaseConfig(env({ DATABASE_URL: "postgres://u:p@db.example.com:5432/wedding" }))).toEqual({
      dialect: "postgres",
      location: "postgres://u:p@db.example.com:5432/wedding",
    });
    expect(resolveDatabaseConfig(env({ POSTGRES_URL: "postgresql://u:p@neon.tech/db" })).dialect).toBe("postgres");
    expect(resolveDatabaseConfig(env({ DATABASE_URL: " ", POSTGRES_URL: "postgres://x/y" })).dialect).toBe("postgres");

    const sqlite = resolveDatabaseConfig(env({ DATABASE_URL: "file:./data/other.db" }));
    expect(sqlite.dialect).toBe("sqlite");
    expect(sqlite.location).toMatch(/data[/\\]other\.db$/);
    expect(resolveDatabaseConfig(env({ DATABASE_URL: "sqlite://tmp/x.db" })).location).toMatch(/tmp[/\\]x\.db$/);
    expect(resolveDatabaseConfig(env({})).location).toMatch(/data[/\\]wedding-planner\.db$/);

    expect(() => resolveDatabaseConfig(env({ VERCEL: "1" }))).toThrow(/SQLite cannot be used on Vercel/);
    expect(resolveDatabaseConfig(env({ VERCEL: "1", DATABASE_URL: "postgres://x/y" })).dialect).toBe("postgres");
  });

  it("describes the database without its password", () => {
    expect(
      describeDatabase({ dialect: "postgres", location: "postgres://user:secret@db.example.com:5432/wedding" }),
    ).toBe("PostgreSQL (db.example.com/wedding)");
    expect(describeDatabase({ dialect: "postgres", location: "not a url" })).toBe("PostgreSQL");
    expect(describeDatabase({ dialect: "sqlite", location: "/data/w.db" })).toBe("SQLite (/data/w.db)");
    expect(["sqlite", "postgres"]).toContain(getDialect());
  });
});

describe("sessions over time", () => {
  it("are renewed in their second half and end when expired", async () => {
    const db = await getDb();
    const user = await createUser(db, "anna", "a long enough password");
    const start = new Date("2027-01-01T10:00:00Z");
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(start);
    const { token } = await createSession(db, user.id);

    vi.setSystemTime(start.getTime() + SESSION_TTL_MS / 4);
    expect(await getSessionUser(db, token)).toMatchObject({ username: "anna", renewed: false });

    // In its second half: extended to a full 30 days from now, and the cookie with it.
    const later = start.getTime() + (SESSION_TTL_MS * 3) / 4;
    vi.setSystemTime(later);
    cookieJar.set("gather_session", token);
    cookieJar.set("__Host-gather_session", token);
    expect(await requireUser()).toEqual({
      id: user.id,
      username: "anna",
      email: null,
      event: { id: TEST_EVENT_ID, name: "Nunta", role: "admin", receipts: "manage", budget: "see", cancelled_at: null },
    });
    expect(await getSessionUser(db, token)).toMatchObject({ expiresAt: later + SESSION_TTL_MS, renewed: false });

    vi.setSystemTime(later + SESSION_TTL_MS + 1);
    expect(await getSessionUser(db, token)).toBeNull();
    expect(await db.selectFrom("sessions").selectAll().execute()).toEqual([]);
    await expect(requireUser()).rejects.toThrow("Authentication required");
  });

  it("are unknown for a made-up token", async () => {
    expect(await getSessionUser(await getDb(), "made-up")).toBeNull();
  });
});

describe("account commands", () => {
  it("list, change and remove accounts", async () => {
    const db = await getDb();
    await createUser(db, "Zoe", "a long enough password");
    await createUser(db, "anna", "a long enough password");
    await expect(createUser(db, "ANNA", "a long enough password")).rejects.toThrow();

    expect((await listUsers(db)).map((user) => [user.username, user.locked, user.lastLoginAt])).toEqual([
      ["anna", false, null],
      ["zoe", false, null],
    ]);

    // Five wrong passwords lock the account; a new password unlocks it.
    for (let attempt = 0; attempt < 5; attempt++) {
      await expect(authenticate(db, "anna", "wrong password!")).rejects.toThrow();
    }
    expect((await listUsers(db)).find((user) => user.username === "anna")?.locked).toBe(true);
    await setPassword(db, "anna", "a brand new password");
    expect((await listUsers(db)).find((user) => user.username === "anna")?.locked).toBe(false);
    await expect(authenticate(db, "anna", "a brand new password")).resolves.toMatchObject({ username: "anna" });
    expect((await listUsers(db)).find((user) => user.username === "anna")?.lastLoginAt).toBeInstanceOf(Date);

    await expect(setPassword(db, "nobody", "a long enough password")).rejects.toThrow('User "nobody" not found');
    await deleteUser(db, "ZOE");
    await expect(deleteUser(db, "zoe")).rejects.toThrow('User "zoe" not found');
    expect((await listUsers(db)).map((user) => user.username)).toEqual(["anna"]);
  });
});

it("signs in through the helper used by the other tests", async () => {
  await signIn();
  expect(await requireUser()).toMatchObject({ username: "tester" });
});
