import { currentActor, currentEventId } from "@/lib/audit";
import { hashPassword } from "@/lib/auth/password";
import { insertAccount, setPassword, TEMP_PASSWORD_MS, temporaryPassword, usernameSchema } from "@/lib/auth/users";
import type { DB } from "@/lib/db";
import { receiptsOf, type Member, type MemberChange, type MemberPassword, type NewMember } from "@/lib/domain/members";
import { HttpError } from "@/lib/errors";

/*
 * Who has access to the wedding and what they may do in it, managed by its
 * admins. Accounts aren't planning data: their changes don't go into the
 * history that everyone reads, and undoing one could bring a password back.
 *
 * An account can be in several weddings. An admin decides about their own
 * wedding only: they can't replace a password that opens another one too, and
 * removing someone deletes the account only when this was their last wedding.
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

const OWNER_STAYS = "Whoever made this wedding stays its admin";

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

export async function listMembers(db: DB): Promise<Member[]> {
  requireAdmin();
  return (await members(db).orderBy("users.username").execute()).map(toApi);
}

/** Adds an account with a temporary password, which only this answer tells. */
export async function addMember(db: DB, input: NewMember): Promise<MemberPassword> {
  requireAdmin();
  checkReceipts(input);
  const username = usernameSchema.parse(input.username);
  const password = temporaryPassword();
  const password_hash = await hashPassword(password);
  if (await db.selectFrom("users").select("id").where("username", "=", username).executeTakeFirst()) {
    throw new HttpError(409, "This username is already taken");
  }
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

/** Replaces a lost password with a temporary one and signs them out everywhere. */
export async function resetMemberPassword(db: DB, id: number): Promise<MemberPassword> {
  requireAdmin();
  if (id === currentActor().userId) throw new HttpError(409, "Change your own password in Settings");
  const { username } = await findMember(db, id);
  if (await isElsewhere(db, id)) throw new HttpError(409, "This account is also used for another wedding, so its password can't be replaced here");
  const password = temporaryPassword();
  await setPassword(db, username, password, Date.now() + TEMP_PASSWORD_MS);
  return { member: toApi(await findMember(db, id)), password };
}

/** Takes someone out of the wedding, and deletes an account left without any. What they changed in the plan stays. */
export async function removeMember(db: DB, id: number): Promise<{ ok: true }> {
  requireAdmin();
  if (id === currentActor().userId) throw new HttpError(409, "You can't remove your own account");
  if (isOwner(await findMember(db, id))) throw new HttpError(409, OWNER_STAYS);
  await db.transaction().execute(async (trx) => {
    if (await isElsewhere(trx, id)) {
      await trx.deleteFrom("event_members").where("user_id", "=", id).where("event_id", "=", currentEventId()).execute();
    } else {
      await trx.deleteFrom("users").where("id", "=", id).execute();
    }
  });
  return { ok: true };
}
