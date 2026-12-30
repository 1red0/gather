import type { UserRole } from "@/shared/domain/enums";
import type { Access } from "@/shared/domain/members";
import { HttpError, refuse } from "@/shared/errors";

import type { DB } from "../db";
import { emailSchema, emailTaken, usernameSchema } from "./identity-fields";
import { oldestEvent, parseRole } from "./memberships";
import { hashPassword } from "./password";
import { passwordSchema } from "./schemas";
import type { PublicUser } from "./temporary-password";

/** A wedding for the first account to own, on a server where every wedding was deleted. */
async function newEvent(db: DB): Promise<number> {
  return (
    await db
      .insertInto("events")
      .values({ name: "Nunta", created_by: null, created_at: Date.now() })
      .returning("id")
      .executeTakeFirstOrThrow()
  ).id;
}

/** Stores a new account as a member of a wedding; its first member owns it, unless someone does already. */
export async function insertAccount(
  db: DB,
  {
    username,
    password_hash,
    temp_password_expires_at = null,
  }: { username: string; password_hash: string; temp_password_expires_at?: number | null },
  membership: Access & { event_id: number },
): Promise<number> {
  const created_at = Date.now();
  return db.transaction().execute(async (trx) => {
    const { id } = await trx
      .insertInto("users")
      // `role` here is only what the release before weddings would go by, should it come back: the least.
      .values({ username, password_hash, temp_password_expires_at, created_at, role: "viewer" })
      .returning("id")
      .executeTakeFirstOrThrow();
    const others = await trx
      .selectFrom("event_members")
      .select("id")
      .where("event_id", "=", membership.event_id)
      .limit(1)
      .executeTakeFirst();
    await trx
      .insertInto("event_members")
      .values({ ...membership, user_id: id, created_at })
      .execute();
    if (!others)
      await trx
        .updateTable("events")
        .set({ created_by: id })
        .where("id", "=", membership.event_id)
        .where("created_by", "is", null)
        .execute();
    return id;
  });
}

/**
 * Creates an account in a wedding (the first one, unless told otherwise). Its
 * first member is always the admin, whatever role is asked for: someone has to
 * manage the others.
 */
export async function createUser(
  db: DB,
  username: string,
  password: string,
  { role = "editor", eventId }: { role?: UserRole; eventId?: number } = {},
): Promise<PublicUser & { role: UserRole }> {
  const name = usernameSchema.parse(username);
  const passwordHash = await hashPassword(passwordSchema.parse(password));
  const existing = await db.selectFrom("users").select("id").where("username", "=", name).executeTakeFirst();
  if (existing) throw new HttpError(409, `User "${name}" already exists`);
  const event_id = eventId ?? (await oldestEvent(db)) ?? (await newEvent(db));
  const first = !(await db
    .selectFrom("event_members")
    .select("id")
    .where("event_id", "=", event_id)
    .limit(1)
    .executeTakeFirst());
  const given = first ? "admin" : parseRole(role);
  const id = await insertAccount(
    db,
    { username: name, password_hash: passwordHash },
    { event_id, role: given, receipts: "none", budget: "see" },
  );
  return { id, username: name, role: given };
}

/**
 * Creates an account for someone who signs up by themselves. It is in no
 * wedding: they make their own, or are added to someone's.
 */
export async function signUp(db: DB, username: string, emailAddress: string, password: string): Promise<PublicUser> {
  const name = usernameSchema.parse(username);
  const email = emailSchema.parse(emailAddress);
  return insertSignedUp(db, {
    username: name,
    email,
    password_hash: await hashPassword(passwordSchema.parse(password)),
  });
}

/** Stores an account its person made themselves, in no wedding. */
export async function insertSignedUp(
  db: DB,
  account: { username: string; email: string; password_hash: string },
): Promise<PublicUser> {
  const now = Date.now();
  const created = await db
    .insertInto("users")
    .values({ ...account, created_at: now, last_login_at: now, role: "viewer", signed_up: 1 })
    // Also when two people ask for the same username or email at once.
    .onConflict((conflict) => conflict.doNothing())
    .returning("id")
    .executeTakeFirst();
  if (!created) throw refuse(409, (await emailTaken(db, account.email)) ? "emailHasAccount" : "usernameTaken");
  return { id: created.id, username: account.username };
}
