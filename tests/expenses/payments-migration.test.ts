/** Databases from before each payment had a row of its own. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { shouldAutoMigrate } from "@/server/db";
import { todayInRomania } from "@/shared/domain/dates";
import { signIn } from "../support/accounts";
import { buildMigrations } from "@/server/db/migrations";
import { itemAt } from "@/shared/item-at";
import { withOldDatabase, type OldDatabase } from "../support/databases";

/** BNR as the tests know it: rates by day; a missing day has none. */
const bnr = vi.hoisted((): { rates: Record<string, number | undefined> } => ({ rates: {} }));

vi.mock("@/features/expenses/server/exchange-rates", () => ({
  rateOn: async (_db: unknown, day: string) => (bnr.rates[day] ? { date: day, rate: bnr.rates[day] } : null),
}));

beforeEach(async () => {
  bnr.rates = { "2026-12-01": 5, "2026-12-02": 5.1 };
  await signIn();
});

describe("payments migration", () => {
  it("turns what was paid so far into one RON payment made today, and can be taken back", async () => {
    // Only what came before it, so this keeps testing the same step when later migrations land.
    const upToPayments = Object.fromEntries(
      Object.entries(buildMigrations("sqlite")).filter(([name]) => name <= "2026_12_23_0002_payments"),
    );
    const check = async ({ db, finish, undoLast }: OldDatabase) => {
      await db
        .insertInto("attires")
        .values([
          { attire_type: "bride", description: "Paid in part", price: 4000, amount_paid: 1000 },
          { attire_type: "groom", description: "Nothing paid", price: 900, amount_paid: 0 },
          { attire_type: "groom", description: "Never filled in", price: 900, amount_paid: null },
        ])
        .execute();
      await db.insertInto("other_expenses").values({ name: "Rings", price: 2500, amount_paid: 2500 }).execute();

      await finish();
      expect(
        await db
          .selectFrom("payments")
          .select(["item_table", "item_id", "paid_on", "amount", "currency", "rate"])
          .orderBy("id")
          .execute(),
      ).toEqual([
        { item_table: "attires", item_id: 1, paid_on: todayInRomania(), amount: 1000, currency: "RON", rate: null },
        {
          item_table: "other_expenses",
          item_id: 1,
          paid_on: todayInRomania(),
          amount: 2500,
          currency: "RON",
          rate: null,
        },
      ]);
      expect(
        (await db.selectFrom("attires").select("currency").execute()).map((row: { currency: string }) => row.currency),
      ).toEqual(["RON", "RON", "RON"]);

      await undoLast();
      expect(itemAt(await db.selectFrom("attires").select("amount_paid").orderBy("id").execute(), 0).amount_paid).toBe(
        1000,
      );
    };
    await withOldDatabase("2026_12_19_0005_guest_rsvp_group_id", check, upToPayments);
  });

  it("doesn't run on a Vercel preview, which shares the live database, unless told to", () => {
    const env = (values: Record<string, string>) => values as unknown as NodeJS.ProcessEnv;
    expect(shouldAutoMigrate(env({ VERCEL: "1", VERCEL_ENV: "preview" }))).toBe(false);
    expect(shouldAutoMigrate(env({ VERCEL: "1", VERCEL_ENV: "preview", DATABASE_AUTO_MIGRATE: "true" }))).toBe(true);
    expect(shouldAutoMigrate(env({ VERCEL: "1", VERCEL_ENV: "production" }))).toBe(true);
    expect(shouldAutoMigrate(env({}))).toBe(true);
    expect(shouldAutoMigrate(env({ DATABASE_AUTO_MIGRATE: "false" }))).toBe(false);
  });
});
