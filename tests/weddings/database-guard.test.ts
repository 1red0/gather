/** The plugin that keeps every query inside the open wedding (src/server/db/event-scope.ts). */
import { sql } from "kysely";
import { describe, expect, it } from "vitest";
import { AUDITED_TABLES } from "@/server/audit/snapshots";
import { runAs } from "@/server/actor";
import { getDb } from "@/server/db";
import { EVENT_TABLES } from "@/server/db/event-scope";
import { TEST_EVENT_ID, addWedding } from "../support/accounts";
import { OTHER } from "./planned-wedding";

describe("the guard on the database", () => {
  const as = <T>(eventId: number | undefined, work: () => Promise<T>) =>
    runAs({ userId: null, name: "test", eventId }, work);

  it("refuses planning data when no wedding is chosen", async () => {
    const db = await getDb();
    const queries: Array<() => Promise<unknown>> = [
      () => db.selectFrom("guests").selectAll().execute(),
      () => db.insertInto("tasks").values({ title: "x", due_date: null, done: 0, notes: null }).execute(),
      () => db.updateTable("tasks").set({ title: "x" }).execute(),
      () => db.deleteFrom("tasks").execute(),
      () =>
        db
          .selectFrom("users")
          .select((eb) => eb.selectFrom("guests").select("name").limit(1).as("name"))
          .execute(),
    ];
    for (const query of queries) await expect(as(undefined, query)).rejects.toThrow(/no wedding/i);
    await as(undefined, () => db.selectFrom("users").selectAll().execute());
  });

  it("covers subqueries, joins, aliases and raw conditions", async () => {
    const db = await getDb();
    const second = await addWedding("Nunta Irinei", OTHER);
    const task = (title: string) => ({ title, due_date: null, done: 0 as const, notes: null });
    await as(TEST_EVENT_ID, () =>
      db
        .insertInto("tasks")
        .values([task("a"), task("b")])
        .execute(),
    );
    await as(second, () => db.insertInto("tasks").values(task("c")).execute());

    await as(second, async () => {
      expect(await db.selectFrom("tasks as t").select("t.title").execute()).toEqual([{ title: "c" }]);
      // An "or" in raw SQL must not reach around the wedding's condition.
      expect(
        await db
          .selectFrom("tasks")
          .select("title")
          .where(sql<boolean>`title = 'a' or 1 = 1`)
          .execute(),
      ).toEqual([{ title: "c" }]);
      const joined = await db
        .selectFrom("events")
        .leftJoin("tasks", (join) => join.on(sql<boolean>`1 = 1 or 1 = 1`))
        .select("tasks.title")
        .where("events.id", "=", TEST_EVENT_ID)
        .execute();
      expect(joined).toEqual([{ title: "c" }]);
      const counted = await db
        .selectFrom("events")
        .select((eb) =>
          eb
            .selectFrom("tasks")
            .select((inner) => inner.fn.countAll().as("n"))
            .as("n"),
        )
        .where("events.id", "=", TEST_EVENT_ID)
        .executeTakeFirstOrThrow();
      expect(Number(counted.n)).toBe(1);
      await db
        .updateTable("tasks")
        .set({ title: "changed" })
        .where(sql<boolean>`title = 'a' or 1 = 1`)
        .execute();
      await db
        .deleteFrom("tasks")
        .where(sql<boolean>`title = 'a' or 1 = 1`)
        .execute();
    });
    expect(await as(TEST_EVENT_ID, () => db.selectFrom("tasks").select("title").orderBy("id").execute())).toEqual([
      { title: "a" },
      { title: "b" },
    ]);
  });

  it("refuses writes it can't keep in one wedding", async () => {
    const db = await getDb();
    const values = { title: "x", due_date: null, done: 0 as const, notes: null };
    await expect(
      as(TEST_EVENT_ID, () =>
        db
          .insertInto("tasks")
          .values(values)
          .onConflict((c) => c.column("id").doUpdateSet({ title: "x" }))
          .execute(),
      ),
    ).rejects.toThrow(/not supported/);
    await expect(
      as(TEST_EVENT_ID, () =>
        db
          .insertInto("tasks")
          .columns(["title"])
          .expression((eb) => eb.selectFrom("tasks").select("title"))
          .execute(),
      ),
    ).rejects.toThrow(/not supported/);
    await expect(
      as(TEST_EVENT_ID, () =>
        db
          .insertInto("tasks")
          .values({ ...values, event_id: 2 } as typeof values)
          .execute(),
      ),
    ).rejects.toThrow(/not supported/);
    await expect(
      as(TEST_EVENT_ID, () =>
        db
          .updateTable("tasks")
          .set({ event_id: 2 } as object)
          .execute(),
      ),
    ).rejects.toThrow(/not supported/);
  });

  it("knows every table that belongs to a wedding", async () => {
    const tables = await (await getDb()).introspection.getTables();
    const withEvent = tables
      .filter((table) => table.columns.some((column) => column.name === "event_id"))
      .map((table) => table.name);
    expect(withEvent.filter((name) => !["sessions", "event_members", "event_invites"].includes(name)).sort()).toEqual(
      [...EVENT_TABLES].sort(),
    );
    expect(EVENT_TABLES).toEqual(expect.arrayContaining([...AUDITED_TABLES]));
  });
});
