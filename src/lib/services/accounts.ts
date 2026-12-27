import { currentActor } from "@/lib/audit";
import { hashPassword } from "@/lib/auth/password";
import { setEmail } from "@/lib/auth/identities";
import { setPassword, TEMP_PASSWORD_MS, temporaryPassword, usernameSchema } from "@/lib/auth/users";
import type { DB } from "@/lib/db";
import type { Account, AccountPassword } from "@/lib/domain/accounts";
import { HttpError } from "@/lib/errors";

/*
 * Every account there is, whichever weddings it is in, for the master account
 * alone. What someone may do in a wedding stays with that wedding's members
 * (services/members.ts), which the master account can open too.
 */

function requireMaster(): void {
  if (!currentActor().master) throw new HttpError(403, "Only the master account can manage all accounts");
}

const millis = (value: number | string | null) => (value === null ? null : Number(value));

export async function listAccounts(db: DB): Promise<Account[]> {
  requireMaster();
  const users = await db.selectFrom("users").select(["id", "username", "email", "master", "created_at", "last_login_at", "temp_password_expires_at"]).orderBy("username").execute();
  const memberships = await db
    .selectFrom("event_members")
    .innerJoin("events", "events.id", "event_members.event_id")
    .select(["events.id", "events.name", "events.created_by", "event_members.user_id", "event_members.role"])
    .orderBy("event_members.id")
    .execute();
  const google = new Set((await db.selectFrom("user_identities").select("user_id").execute()).map(({ user_id }) => user_id));
  const weddings = Map.groupBy(memberships, ({ user_id }) => user_id);
  return users.map((user) => ({
    id: user.id,
    username: user.username,
    email: user.email,
    google: google.has(user.id),
    master: Boolean(user.master),
    created_at: Number(user.created_at),
    last_login_at: millis(user.last_login_at),
    temp_password_expires_at: millis(user.temp_password_expires_at),
    weddings: (weddings.get(user.id) ?? []).map(({ id, name, role, created_by }) => ({ id, name, role, owner: created_by === user.id })),
  }));
}

async function findAccount(db: DB, id: number): Promise<Account> {
  const account = (await listAccounts(db)).find((other) => other.id === id);
  if (!account) throw new HttpError(404, "Account not found");
  return account;
}

/** Makes an account in no wedding yet, with a temporary password that only this answer tells. */
export async function createAccount(db: DB, input: string): Promise<AccountPassword> {
  requireMaster();
  const username = usernameSchema.parse(input);
  const password = temporaryPassword();
  const now = Date.now();
  const created = await db
    .insertInto("users")
    .values({ username, password_hash: await hashPassword(password), temp_password_expires_at: now + TEMP_PASSWORD_MS, created_at: now, role: "viewer" })
    .onConflict((conflict) => conflict.doNothing())
    .returning("id")
    .executeTakeFirst();
  if (!created) throw new HttpError(409, "This username already has an account");
  return { account: await findAccount(db, created.id), password };
}

/** Fills in, corrects or removes anyone's email. */
export async function changeAccountEmail(db: DB, id: number, email: string | null): Promise<Account> {
  requireMaster();
  await findAccount(db, id);
  await setEmail(db, id, email);
  return findAccount(db, id);
}

/** Replaces anyone's password with a temporary one signs them out everywhere and unlinks their Google account. */
export async function resetAccountPassword(db: DB, id: number): Promise<AccountPassword> {
  requireMaster();
  if (id === currentActor().userId) throw new HttpError(409, "Change your own password in Settings");
  const { username } = await findAccount(db, id);
  const password = temporaryPassword();
  await setPassword(db, username, password, Date.now() + TEMP_PASSWORD_MS);
  return { account: await findAccount(db, id), password };
}

/** Deletes an account. Its weddings stay, with their other members; one it owned has no owner until it is handed to someone. */
export async function deleteAccount(db: DB, id: number): Promise<{ ok: true }> {
  requireMaster();
  if (id === currentActor().userId) throw new HttpError(409, "You can't remove your own account");
  const result = await db.deleteFrom("users").where("id", "=", id).executeTakeFirst();
  if (!Number(result.numDeletedRows)) throw new HttpError(404, "Account not found");
  return { ok: true };
}
