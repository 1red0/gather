/**
 * A pair gives one gift, recorded on the guest who brings the plus-one:
 * a plus-one's amount is added to that guest's (the total stays the same).
 * Nothing to undo: the amounts can't be split again.
 */

import { sql } from "kysely";

import type { AnyDb } from "./ddl";

export async function up(db: AnyDb): Promise<void> {
  const pairs = await sql<{
    holder: number;
    plus_one: number;
    holder_gift: number | string | null;
    plus_one_gift: number | string;
  }>`
          SELECT g.id AS holder, p.id AS plus_one, g.gift_amount AS holder_gift, p.gift_amount AS plus_one_gift
          FROM guests g JOIN guests p ON p.id = g.partner_id
          WHERE p.partner_id IS NULL AND p.gift_amount IS NOT NULL AND g.guest_type NOT IN ('bride', 'groom')`.execute(
    db,
  );
  for (const pair of pairs.rows) {
    const total = Number(pair.holder_gift ?? 0) + Number(pair.plus_one_gift);
    await db.updateTable("guests").set({ gift_amount: total }).where("id", "=", pair.holder).execute();
    await db.updateTable("guests").set({ gift_amount: null }).where("id", "=", pair.plus_one).execute();
  }
}
