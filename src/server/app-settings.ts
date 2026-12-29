import type { Kysely } from "kysely";

import type { AppSettingsTable } from "./db/tables/accounts";
import type { Database } from "./db/types";

/** Numbers the master account chose for the whole app. */
type Name = AppSettingsTable["name"];

/** Undefined until it is set: the usual value counts then. */
export async function readSetting(db: Kysely<Database>, name: Name): Promise<number | undefined> {
  return (await db.selectFrom("app_settings").select("value").where("name", "=", name).executeTakeFirst())?.value;
}

export async function saveSetting(db: Kysely<Database>, name: Name, value: number): Promise<void> {
  await db
    .insertInto("app_settings")
    .values({ name, value })
    .onConflict((conflict) => conflict.column("name").doUpdateSet({ value }))
    .execute();
}
