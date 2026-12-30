import type { Kysely } from "kysely";

import type { Database } from "./db/types";

/*
 * Who runs the app and where to write to them: shown in the privacy notice,
 * to whoever needs more storage or weddings, and to someone whose account is
 * blocked. The master account sets both (features/privacy/server/contact.ts);
 * until then the email is the server's SUPPORT_EMAIL.
 */

export interface Contact {
  name: string | null;
  email: string | null;
}

export const serverContact = (): Contact => ({ name: null, email: process.env.SUPPORT_EMAIL?.trim() || null });

export async function readContact(db: Kysely<Database>): Promise<Contact> {
  const rows = await db
    .selectFrom("app_texts")
    .select(["name", "value"])
    .where("name", "in", ["contact_name", "contact_email"])
    .execute();
  const chosen = new Map(rows.map(({ name, value }) => [name, value]));
  return { name: chosen.get("contact_name") ?? null, email: chosen.get("contact_email") ?? serverContact().email };
}
