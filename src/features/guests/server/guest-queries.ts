import { sql } from "kysely";

import type { DB } from "@/server/db";
import type { GuestSide, GuestType, MenuType } from "@/shared/domain/enums";
import { refuse } from "@/shared/errors";

import { toGuest, type Guest } from "./guest-model";

export async function listGuests(
  db: DB,
  options: { offset: number; limit: number; guestType?: GuestType; guestSide?: GuestSide; menuType?: MenuType },
): Promise<Guest[]> {
  const { guestType, guestSide, menuType } = options;
  const rows = await db
    .selectFrom("guests")
    .selectAll()
    .where((eb) =>
      eb.and([
        ...(guestType ? [eb("guest_type", "=", guestType)] : []),
        ...(guestSide ? [eb("guest_side", "=", guestSide)] : []),
        ...(menuType ? [eb("menu_type", "=", menuType)] : []),
      ]),
    )
    .orderBy("id")
    .offset(options.offset)
    .limit(options.limit)
    .execute();
  return rows.map(toGuest);
}

/** Case-insensitive substring search on the guest name. */
export async function searchGuestsByName(db: DB, term: string): Promise<Guest[]> {
  const search = term.trim().toLowerCase();
  if (!search) return [];
  const pattern = `%${search.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
  const rows = await db
    .selectFrom("guests")
    .selectAll()
    // Postgres and SQLite both accept an explicit ESCAPE character.
    .where(sql<boolean>`lower(name) like ${pattern} escape '\\'`)
    .orderBy("id")
    .limit(1000)
    .execute();
  return rows.map(toGuest);
}

export async function findGuestByExactName(db: DB, name: string): Promise<Guest> {
  const row = await db.selectFrom("guests").selectAll().where("name", "=", name).orderBy("id").executeTakeFirst();
  if (!row) throw refuse(404, "guestNotFound");
  return toGuest(row);
}
