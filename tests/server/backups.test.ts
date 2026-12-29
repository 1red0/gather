/** A backup holds everything, and restoring it brings it back. */
import { beforeEach, describe, expect, it } from "vitest";
import { call } from "../support/api";
import { TEST_USER, signIn } from "../support/accounts";
import { addGuest } from "../support/guests";
import { withBackup } from "../support/databases";
import { itemAt } from "@/shared/item-at";

beforeEach(signIn);

describe("backups", () => {
  it("copies every row into a fresh SQLite file and back", async () => {
    const { getDb } = await import("@/server/db");
    const { copyAllData, countRows } = await import("@/server/db/copy");
    await addGuest({ name: "Vlad", plus_one: true, partner: { name: "Irina", menu_type: "standard" } });
    await call("tasks", "POST", { body: { title: "Send invitations", done: true } });

    await withBackup(async (backup) => {
      const db = await getDb();
      await copyAllData(db, backup, "sqlite");
      const counts = await countRows(backup);
      expect(counts).toMatchObject({ users: 2, guests: 2, tasks: 1 });
      expect(counts.audit_log).toBeGreaterThan(0);
      const copied = await backup.selectFrom("guests").selectAll().orderBy("id").execute();
      expect(itemAt(copied, 0).partner_id).toBe(itemAt(copied, 1).id);

      // Restore over changed data.
      await call("tasks", "POST", { body: { title: "Extra" } });
      const { getDialect } = await import("@/server/db");
      await copyAllData(backup, db, getDialect());
      // Accounts come from the backup, so sessions are gone: sign in again.
      expect((await call("login", "POST", { body: TEST_USER })).status).toBe(200);
      const tasks = (await call("tasks", "GET")).body as Array<Record<string, unknown>>;
      expect(tasks).toEqual([expect.objectContaining({ title: "Send invitations", done: true })]);
    });
  });
});
