/** Databases and backups from when there was only one wedding. */
import { type Kysely } from "kysely";
import { describe, expect, it } from "vitest";
import { OUTSIDE_REQUEST, runAs } from "@/server/actor";
import { getDb, getDialect } from "@/server/db";
import { copyAllData } from "@/server/db/copy";
import { acrossEvents } from "@/server/db/event-scope";
import { buildMigrations } from "@/server/db/migrations";
import { itemAt } from "@/shared/item-at";
import { ok, at } from "../support/api";
import { TEST_USER, TEST_EVENT_ID, signIn, signInAs, addWedding } from "../support/accounts";
import { migrationNamed, migratorOf, withBackup, withDatabaseFile } from "../support/databases";
import { OTHER, planWedding, rowsOf } from "./planned-wedding";

const MIGRATION = "2026_12_26_0001_events";

describe("the events migration", () => {
  const plain = async () => acrossEvents(await getDb()) as unknown as Kysely<Record<string, Record<string, unknown>>>;

  it("moves an existing wedding and its accounts into one event, and can be taken back", async () => {
    const db = await plain();
    const migration = migrationNamed(MIGRATION);
    const invites = migrationNamed("2026_12_27_invites");
    const calendarLinks = migrationNamed("2027_01_09_calendar_links");
    const cancelled = migrationNamed("2027_01_10_cancelled_weddings");
    const usedInvites = migrationNamed("2027_01_01_used_invites");
    const budget = migrationNamed("2027_01_02_budget_access");
    const dayPlan = migrationNamed("2027_01_07_day_plan");
    const inviteNames = migrationNamed("2027_01_03_invite_names");
    const limits = migrationNamed("2026_12_27_storage_limits");
    const offers = migrationNamed("2027_01_07_wedding_offers");
    await signIn();
    await planWedding();
    // Its table goes with its step, and comes back empty.
    await db.deleteFrom("day_moments").execute();
    const before = await rowsOf(TEST_EVENT_ID);
    // They build on what this one makes, so they go first and come back last.
    await calendarLinks.down(db);
    await dayPlan.down(db);
    await offers.down(db);
    await inviteNames.down(db);
    await cancelled.down(db);
    await budget.down(db);
    await usedInvites.down(db);
    await invites.down(db);
    await limits.down(db);
    await migration.down(db);
    try {
      await db.deleteFrom("users").execute();
      for (const [username, role, receipts] of [
        ["mihai", "editor", "see"],
        ["andrei", "admin", "none"],
        ["nasii", "viewer", "none"],
      ]) {
        await db.insertInto("users").values({ username, password_hash: "x", created_at: 1, role, receipts }).execute();
      }
    } finally {
      await migration.up(db);
      await limits.up(db);
      await invites.up(db);
      await usedInvites.up(db);
      await budget.up(db);
      await cancelled.up(db);
      await dayPlan.up(db);
      await inviteNames.up(db);
      await calendarLinks.up(db);
      await offers.up(db);
    }

    expect(await rowsOf(TEST_EVENT_ID)).toEqual(before);
    const events = await db.selectFrom("events").selectAll().execute();
    expect(events).toHaveLength(1);
    const event = itemAt(events, 0);
    expect(event).toMatchObject({ id: TEST_EVENT_ID, name: "Nunta" });
    const members = await db
      .selectFrom("event_members")
      .innerJoin("users", "users.id", "event_members.user_id")
      .select(["users.id", "username", "event_id", "event_members.role"])
      .select(["event_members.receipts", "event_members.budget"])
      .orderBy("event_members.id")
      .execute();
    expect(members).toEqual([
      expect.objectContaining({ username: "mihai", event_id: TEST_EVENT_ID, role: "editor", receipts: "see" }),
      expect.objectContaining({ username: "andrei", event_id: TEST_EVENT_ID, role: "admin", receipts: "none" }),
      expect.objectContaining({ username: "nasii", event_id: TEST_EVENT_ID, role: "viewer", receipts: "none" }),
    ]);
    // Nobody loses sight of what they saw before there was a permission for it.
    expect(members.map((member) => member.budget)).toEqual(["see", "see", "see"]);
    expect(event.created_by).toBe(itemAt(members, 1).id);
    // The next wedding gets a free id.
    expect(await addWedding("Nunta Irinei", OTHER)).toBeGreaterThan(TEST_EVENT_ID);
  });

  it("puts what the release before it still writes in that first wedding", async () => {
    const db = await plain();
    await db.insertInto("tasks").values({ title: "From the old release", done: 0 }).execute();
    expect((await rowsOf(TEST_EVENT_ID)).tasks).toHaveLength(1);
  });

  it("leaves changes made before it possible to undo", async () => {
    await signIn();
    const { id } = await ok("tasks", "POST", { body: { title: "Old" } });
    await ok("task", "PATCH", at(id, { title: "New" }));
    const [entry] = await ok("history", "GET");
    // As the old release writes it once the column is there: with the column in it.
    const db = await plain();
    const withEvent = (rows: unknown) =>
      JSON.stringify(
        (JSON.parse(String(rows)) as Array<{ row: object }>).map((snap) => ({
          ...snap,
          row: { ...snap.row, event_id: 1 },
        })),
      );
    const stored = await db.selectFrom("audit_log").selectAll().where("id", "=", entry.id).executeTakeFirstOrThrow();
    await db
      .updateTable("audit_log")
      .set({ before_rows: withEvent(stored.before_rows), after_rows: withEvent(stored.after_rows) })
      .where("id", "=", entry.id)
      .execute();
    await ok("undo", "POST", at(entry.id));
    expect(await ok("task", "GET", at(id))).toMatchObject({ title: "Old" });
  });
});

describe("backups", () => {
  it("keep every wedding and its members, whichever is open", async () => {
    await signIn();
    await planWedding();
    const other = await addWedding("Nunta Irinei", OTHER);
    await signInAs(OTHER);
    await planWedding();
    const before = [await rowsOf(TEST_EVENT_ID), await rowsOf(other)];
    await withBackup(async (backup) => {
      const db = await getDb();
      await runAs({ userId: null, name: "script" }, async () => {
        await copyAllData(db, backup, "sqlite");
        await acrossEvents(db).deleteFrom("tasks").execute();
        await copyAllData(backup, db, getDialect());
      });
    });
    expect([await rowsOf(TEST_EVENT_ID), await rowsOf(other)]).toEqual(before);
    await signInAs(OTHER);
    expect(await ok("tasks", "GET")).toHaveLength(1);
  });

  it("of a database from before this release can be restored", async () => {
    await withDatabaseFile(async (old) => {
      const migrator = migratorOf(old.withoutPlugins(), buildMigrations("sqlite"));
      expect((await migrator.migrateTo("2026_12_24_0001_drinks_final_price")).error).toBeUndefined();
      const source = old.withoutPlugins() as unknown as Kysely<Record<string, Record<string, unknown>>>;
      const { hashPassword } = await import("@/server/auth/password");
      await source
        .insertInto("users")
        .values({
          username: "andrei",
          password_hash: await hashPassword(TEST_USER.password),
          created_at: 1,
          role: "admin",
        })
        .execute();
      await source.insertInto("tasks").values({ title: "Call the band", done: 0 }).execute();
      // Copied as `pnpm db:backup` does: the source is only read, not migrated.
      await copyAllData(old, await getDb(), getDialect());
    });
    expect(await (await getDb()).selectFrom("users").select("username").where("master", "=", 1).execute()).toEqual([
      { username: "andrei" },
    ]);
    await signInAs("andrei");
    expect((await ok("tasks", "GET")).map((task: { title: string }) => task.title)).toEqual(["Call the band"]);
    expect(await ok("me", "GET")).toMatchObject({ role: "admin" });
    expect(OUTSIDE_REQUEST.eventId).toBe(TEST_EVENT_ID);
  });
});
