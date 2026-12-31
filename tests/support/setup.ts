/**
 * Shared test setup (loaded by vitest.config.mts):
 *
 * - Points DATABASE_URL at a throwaway SQLite file, or, when TEST_DATABASE_URL
 *   is set, at this worker's own PostgreSQL database (postgres-databases.ts).
 *   Every table is emptied before each test.
 * - Replaces `next/headers`: cookies() with an in-memory cookie jar and
 *   headers() with those of the last call(), since the route handlers run
 *   outside a real Next.js request.
 * - Gives every test one empty wedding to work in, and a master account.
 * - Checks after each test that the history can show what it changed in Romanian.
 * - Makes fetch() fail unless a test stubs it, so no test needs the network.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { afterAll, afterEach, beforeEach, expect, vi } from "vitest";

import { MASTER_USERNAME, TEST_EVENT_ID } from "./accounts";
import { cookieJar, sentHeaders } from "./api";
import { workerDatabase } from "./worker-database";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "wedding-planner-test-"));
process.env.ATTACHMENTS_DIR = path.join(tempDir, "attachments");
const postgres = process.env.TEST_DATABASE_URL;
process.env.DATABASE_URL = postgres
  ? workerDatabase(postgres, process.env.VITEST_POOL_ID ?? 1)
  : `file:${path.join(tempDir, "test.db")}`;

vi.mock("next/headers", async () => {
  const { cookieJar: jar, sentHeaders } = await import("./api");
  return {
    headers: async () => sentHeaders.current,
    cookies: async () => ({
      get: (name: string) => (jar.has(name) ? { name, value: jar.get(name) } : undefined),
      has: (name: string) => jar.has(name),
      set: (name: string, value: string, options?: { maxAge?: number }) => {
        if (!value || options?.maxAge === 0) jar.delete(name);
        else jar.set(name, value);
      },
      delete: (name: string) => jar.delete(name),
    }),
  };
});

beforeEach(async () => {
  cookieJar.clear();
  sentHeaders.current = new Headers();
  // Saving a payment asks BNR for its rate: tests never go out to the network.
  vi.stubGlobal("fetch", async () => {
    throw new Error("No network in tests");
  });
  const { getDb } = await import("@/server/db");
  const { acrossEvents } = await import("@/server/db/event-scope");
  const { OUTSIDE_REQUEST } = await import("@/server/actor");
  const db = acrossEvents(await getDb());
  await db.updateTable("guests").set({ partner_id: null }).execute();
  for (const table of [
    "sessions",
    "guests",
    "tables",
    "venues",
    "attires",
    "decorations",
    "entertainments",
    "photo_videos",
    "other_expenses",
    "payments",
    "attachments",
    "tasks",
    "day_moments",
    "event_details",
    "room_features",
    "room_plan",
    "exchange_rates",
    "app_settings",
    "app_texts",
    "audit_log",
    "throttle_events",
    "calendar_links",
    "event_invites",
    "event_members",
    "events",
    "user_identities",
    "users",
  ] as const) {
    await db.deleteFrom(table).execute();
  }
  // Every test starts with one empty wedding. What a test asks the database or
  // a service directly, not through a route, is about that wedding.
  await db
    .insertInto("events")
    .values({ id: TEST_EVENT_ID, name: "Nunta", created_by: null, created_at: Date.now() })
    .execute();
  OUTSIDE_REQUEST.eventId = TEST_EVENT_ID;
  // And with a master account nobody uses: without one, the first to sign in
  // would become it and be allowed everything. Tests about it: master.test.ts.
  await db
    .insertInto("users")
    .values({ username: MASTER_USERNAME, password_hash: "none", created_at: Date.now(), master: 1 })
    .execute();
});

/** Every change a test makes is one the history page can say in Romanian. */
afterEach(async () => {
  const { getDb } = await import("@/server/db");
  const { acrossEvents } = await import("@/server/db/event-scope");
  const { translateSummary } = await import("@/features/history/model/history-text");
  const { currentLang, setCurrentLang } = await import("@/shared/i18n");
  const written = await acrossEvents(await getDb())
    .selectFrom("audit_log")
    .select("summary")
    .execute();
  const lang = currentLang();
  setCurrentLang("ro");
  const english = written.map(({ summary }) => summary).filter((summary) => translateSummary(summary) === summary);
  setCurrentLang(lang);
  expect(english, "summaries without a pattern in history-text.ts").toEqual([]);
});

afterAll(async () => {
  const { getDb } = await import("@/server/db");
  await (await getDb()).destroy();
  fs.rmSync(tempDir, { recursive: true, force: true });
});
