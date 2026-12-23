/**
 * Shared test setup (loaded by vitest.config.mts):
 *
 * - Points DATABASE_URL at a throwaway SQLite file, or at TEST_DATABASE_URL
 *   (PostgreSQL) when set. Every table is emptied before each test, so never
 *   use a database whose data you want to keep.
 * - Replaces `next/headers` cookies() with an in-memory cookie jar, since the
 *   route handlers run outside a real Next.js request.
 * - Makes fetch() fail unless a test stubs it, so no test needs the network.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { afterAll, beforeEach, vi } from "vitest";

import { cookieJar } from "./helpers";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "wedding-planner-test-"));
process.env.ATTACHMENTS_DIR = path.join(tempDir, "attachments");
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL || `file:${path.join(tempDir, "test.db")}`;

vi.mock("next/headers", async () => {
  const { cookieJar: jar } = await import("./helpers");
  return {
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
  // Saving a payment asks BNR for its rate: tests never go out to the network.
  vi.stubGlobal("fetch", async () => {
    throw new Error("No network in tests");
  });
  const { getDb } = await import("@/lib/db");
  const db = await getDb();
  await db.updateTable("guests").set({ partner_id: null }).execute();
  for (const table of [
    "sessions",
    "users",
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
    "event_details",
    "room_features",
    "room_plan",
    "exchange_rates",
    "audit_log",
    "throttle_events",
  ] as const) {
    await db.deleteFrom(table).execute();
  }
});

afterAll(async () => {
  const { getDb } = await import("@/lib/db");
  await (await getDb()).destroy();
  fs.rmSync(tempDir, { recursive: true, force: true });
});
