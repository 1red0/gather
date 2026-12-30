import type { Kysely } from "kysely";

import { currentActor } from "@/server/actor";
import { readContact, type Contact } from "@/server/contact";
import type { Database } from "@/server/db/types";
import type { ContactInput } from "@/shared/domain/schemas/accounts";
import { refuse } from "@/shared/errors";

/* The master account says who runs the app and where to write to them (src/server/contact.ts). */

type Executor = Kysely<Database>;

function requireMaster(): void {
  if (!currentActor().master) throw refuse(403, "masterOnlyContact");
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
