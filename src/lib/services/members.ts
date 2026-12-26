import { currentActor, currentEventId } from "@/lib/audit";
import { hashPassword } from "@/lib/auth/password";
import { giveWedding, insertAccount, setPassword, TEMP_PASSWORD_MS, temporaryPassword, usernameSchema } from "@/lib/auth/users";
import type { DB } from "@/lib/db";
import { EXISTING_ACCOUNT_MESSAGE, receiptsOf, type AddedMember, type Member, type MemberChange, type MemberPassword, type NewMember } from "@/lib/domain/members";
import { HttpError } from "@/lib/errors";

/*
 * Who has access to the wedding and what they may do in it, managed by its
 * admins. Accounts aren't planning data: their changes don't go into the
 * history that everyone reads, and undoing one could bring a password back.
 *
 * An account can be in several weddings. An admin decides about their own
 * weddings only: they can't replace a password that opens someone else's too,
 * and removing someone deletes the account only when it was made for this
 * wedding and opens no other. An account someone made by signing up is theirs
 * alone: anyone can make a wedding and add them to it, so being its admin
 * gives no say over the account.
 *
 * The master account may replace any password; its own is out of every other
 * admin's reach, and it is never deleted from here.
 */

type Millis = number | string | null;
type Row = Omit<Member, "owner" | "last_login_at" | "temp_password_expires_at"> & { created_by: number | null; last_login_at: Millis; temp_password_expires_at: Millis };

const millis = (value: Millis) => (value === null ? null : Number(value));

const isOwner = (row: Row) => row.id === row.created_by;

const toApi = ({ created_by, ...row }: Row): Member => ({
  ...row,
  owner: row.id === created_by,
  receipts: receiptsOf(row),
  last_login_at: millis(row.last_login_at),
  temp_password_expires_at: millis(row.temp_password_expires_at),
});

const MASTER_PASSWORD = "This is the master account: only its owner can change its password";
const OWNER_STAYS = "The wedding's owner stays its admin";

function requireAdmin(): void {
  if (!currentActor().admin) throw new HttpError(403, "Only an admin can manage members");
}

function checkReceipts({ role, receipts }: MemberChange): void {
  if (role === "viewer" && receipts === "manage") throw new HttpError(422, "A view-only account can only see receipts");
}

/** The members of the wedding that is open; `id` is the account's. */
const members = (db: DB) =>
  db
    .selectFrom("event_members")
    .innerJoin("users", "users.id", "event_members.user_id")
    .select(["users.id", "users.username", "event_members.role", "event_members.receipts", "users.last_login_at", "users.temp_password_expires_at"])
    .select((eb) => eb.selectFrom("events").select("created_by").whereRef("events.id", "=", "event_members.event_id").as("created_by"))
    .where("event_members.event_id", "=", currentEventId());

async function findMember(db: DB, id: number): Promise<Row> {
  const row = await members(db).where("users.id", "=", id).executeTakeFirst();
  if (!row) throw new HttpError(404, "Member not found");
  return row;
}

/** Whether an account also opens a wedding other than this one. */
async function isElsewhere(db: DB, id: number): Promise<boolean> {
  const other = await db.selectFrom("event_members").select("id").where("user_id", "=", id).where("event_id", "!=", currentEventId()).executeTakeFirst();
  return Boolean(other);
}

/** Whether the signed-in admin is one in every wedding an account opens (the master account always is), so its password gives them nothing new. */
async function runsAllTheirs(db: DB, id: number): Promise<boolean> {
  if (currentActor().master) return true;
  const other = await db
    .selectFrom("event_members")
    .select("id")
    .where("user_id", "=", id)
    .where("event_id", "not in", (eb) => eb.selectFrom("event_members as mine").select("mine.event_id").where("mine.user_id", "=", currentActor().userId).where("mine.role", "=", "admin"))
    .executeTakeFirst();
  return !other;
}

/** Whether this is the master account, whose password would open everything. */
async function isMaster(db: DB, id: number): Promise<boolean> {
  return Boolean(await db.selectFrom("users").select("id").where("id", "=", id).where("master", "=", 1).executeTakeFirst());
}

/** Whether the person made the account themselves, on the sign-up page. */
async function isTheirOwn(db: DB, id: number): Promise<boolean> {
  return Boolean(await db.selectFrom("users").select("id").where("id", "=", id).where("signed_up", "=", 1).executeTakeFirst());
}

/** Whether they had the account before they were added here. Those who were members when weddings came, with the first one, didn't. */
async function hadAccount(db: DB, id: number): Promise<boolean> {
  const row = await db
    .selectFrom("event_members")
    .innerJoin("users", "users.id", "event_members.user_id")
    .innerJoin("events", "events.id", "event_members.event_id")
    .select("event_members.id")
    .where("event_members.user_id", "=", id)
    .where("event_members.event_id", "=", currentEventId())
    .whereRef("event_members.created_at", ">", "users.created_at")
    .whereRef("event_members.created_at", ">", "events.created_at")
    .executeTakeFirst();
  return Boolean(row);
}

export async function listMembers(db: DB): Promise<Member[]> {
  requireAdmin();
  return (await members(db).orderBy("users.username").execute()).map(toApi);
}

/**
 * Adds someone who has an account. It takes the admin's word that it is the
 * person they mean: the same username may be a stranger's.
 */
async function addExisting(db: DB, account: { id: number; temp_password_expires_at: Millis }, { role, receipts, existing_account }: NewMember): Promise<AddedMember> {
  if (await members(db).where("users.id", "=", account.id).executeTakeFirst()) throw new HttpError(409, "They are already a member of this wedding");
  // Once they are in two admins' weddings neither can replace a password that got lost, so it has to be their own by then.
  if (account.temp_password_expires_at !== null && !(await runsAllTheirs(db, account.id))) {
    throw new HttpError(409, "This person hasn't chosen their own password yet. Add them after they first sign in");
  }
  if (!existing_account) throw new HttpError(409, EXISTING_ACCOUNT_MESSAGE);
  await db.insertInto("event_members").values({ event_id: currentEventId(), user_id: account.id, role, receipts, created_at: Date.now() }).execute();
  return { member: toApi(await findMember(db, account.id)), password: null };
}

/** Adds someone: a new account gets a temporary password, which only this answer tells. */
export async function addMember(db: DB, input: NewMember): Promise<AddedMember> {
  requireAdmin();
  checkReceipts(input);
  const username = usernameSchema.parse(input.username);
  const account = await db.selectFrom("users").select(["id", "temp_password_expires_at"]).where("username", "=", username).executeTakeFirst();
  if (account) return addExisting(db, account, input);
  if (input.existing_account) throw new HttpError(404, "There is no account with this username");
  const password = temporaryPassword();
  const password_hash = await hashPassword(password);
  const id = await insertAccount(
    db,
    { username, password_hash, temp_password_expires_at: Date.now() + TEMP_PASSWORD_MS },
    { event_id: currentEventId(), role: input.role, receipts: input.receipts },
  );
  return { member: toApi(await findMember(db, id)), password };
}

export async function updateMember(db: DB, id: number, change: MemberChange): Promise<Member> {
  requireAdmin();
  const current = await findMember(db, id);
  const role = change.role ?? current.role;
  // Whoever makes the change stays an admin, so there always is one.
  if (id === currentActor().userId && role !== current.role) throw new HttpError(409, "You can't change your own access");
  if (isOwner(current) && role !== current.role) throw new HttpError(409, OWNER_STAYS);
  checkReceipts({ role, receipts: change.receipts });
  const receipts = change.receipts ?? current.receipts;
  await db.updateTable("event_members").set({ role, receipts }).where("user_id", "=", id).where("event_id", "=", currentEventId()).execute();
  return toApi({ ...current, role, receipts });
}

/**
 * Hands the wedding over to another member. The owner before stays an admin
 * and can leave; only the new owner can hand it back. When the owner's account
 * is gone, any admin says who comes next; the master account always may.
 */
export async function handOver(db: DB, id: number): Promise<Member[]> {
  requireAdmin();
  const { userId, master } = currentActor();
  await db.transaction().execute(async (trx) => {
    const next = await findMember(trx, id);
    if (!master && next.created_by !== null && next.created_by !== userId) throw new HttpError(403, "Only the wedding's owner can hand it over");
    if (id === userId) throw new HttpError(409, "Choose someone else to hand the wedding over to");
    if (next.temp_password_expires_at !== null) throw new HttpError(409, "They have to sign in and choose their own password first");
    await giveWedding(trx, currentEventId(), id);
  });
  return listMembers(db);
}

/** Replaces a lost password with a temporary one and signs them out everywhere. */
export async function resetMemberPassword(db: DB, id: number): Promise<MemberPassword> {
  requireAdmin();
  if (id === currentActor().userId) throw new HttpError(409, "Change your own password in Settings");
  const { username } = await findMember(db, id);
  if (await isMaster(db, id)) throw new HttpError(403, MASTER_PASSWORD);
  if (!currentActor().master && (await isTheirOwn(db, id))) throw new HttpError(409, "They made this account themselves, so you can't replace its password");
  if (!(await runsAllTheirs(db, id))) throw new HttpError(409, "This account also opens a wedding you don't manage, so you can't replace its password");
  const password = temporaryPassword();
  await setPassword(db, username, password, Date.now() + TEMP_PASSWORD_MS);
  return { member: toApi(await findMember(db, id)), password };
}

/** Takes someone out of the wedding, and deletes an account that was made for it and opens no other. What they changed in the plan stays. */
export async function removeMember(db: DB, id: number): Promise<{ ok: true }> {
  requireAdmin();
  if (id === currentActor().userId) throw new HttpError(409, "You can't remove your own account");
  if (isOwner(await findMember(db, id))) throw new HttpError(409, OWNER_STAYS);
  await db.transaction().execute(async (trx) => {
    if ((await isMaster(trx, id)) || (await isTheirOwn(trx, id)) || (await isElsewhere(trx, id)) || (await hadAccount(trx, id))) {
      await trx.deleteFrom("event_members").where("user_id", "=", id).where("event_id", "=", currentEventId()).execute();
    } else {
      await trx.deleteFrom("users").where("id", "=", id).execute();
    }
  });
  return { ok: true };
}
