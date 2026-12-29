import type { Kysely } from "kysely";

import { currentActor } from "@/server/actor";
import type { Database } from "@/server/db/types";
import type { ContactInput } from "@/shared/domain/schemas/accounts";
import { HttpError } from "@/shared/errors";

/*
 * Who runs the app and where to write to them: shown in the privacy notice,
 * and to whoever needs more storage or weddings. The master account sets
 * both; until then the email is the server's SUPPORT_EMAIL.
 */

type Executor = Kysely<Database>;

export interface Contact {
  name: string | null;
  email: string | null;
}

export const serverContact = (): Contact => ({ name: null, email: process.env.SUPPORT_EMAIL?.trim() || null });

export async function readContact(db: Executor): Promise<Contact> {
  const rows = await db
    .selectFrom("app_texts")
    .select(["name", "value"])
    .where("name", "in", ["contact_name", "contact_email"])
    .execute();
  const chosen = new Map(rows.map(({ name, value }) => [name, value]));
  return { name: chosen.get("contact_name") ?? null, email: chosen.get("contact_email") ?? serverContact().email };
}

function requireMaster(): void {
  if (!currentActor().master) throw new HttpError(403, "Only the master account can change the contact");
}

/** The contact as the master account edits it. */
export async function getContact(db: Executor): Promise<Contact> {
  requireMaster();
  return readContact(db);
}

export async function setContact(db: Kysely<Database>, { name, email }: ContactInput): Promise<Contact> {
  requireMaster();
  return db.transaction().execute(async (trx) => {
    await trx.deleteFrom("app_texts").where("name", "in", ["contact_name", "contact_email"]).execute();
    await trx
      .insertInto("app_texts")
      .values([
        { name: "contact_email", value: email },
        ...(name ? [{ name: "contact_name" as const, value: name }] : []),
      ])
      .execute();
    return readContact(trx);
  });
}
