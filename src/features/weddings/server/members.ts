import { currentActor, currentEventId } from "@/server/actor";
import { hashPassword } from "@/server/auth/password";
import { giveWedding } from "@/server/auth/memberships";
import { insertAccount } from "@/server/auth/new-accounts";
import { setPassword } from "@/server/auth/change-password";
import { TEMP_PASSWORD_MS, temporaryPassword } from "@/server/auth/temporary-password";
import { usernameSchema } from "@/server/auth/identity-fields";
import type { DB } from "@/server/db";
import {
  EXISTING_ACCOUNT_MESSAGE,
  receiptsOf,
  type AddedMember,
  type Member,
  type MemberChange,
  type MemberPassword,
  type NewMember,
} from "@/shared/domain/members";
import { HttpError } from "@/shared/errors";

import { checkMayReceive } from "./wedding-limit";

/*
 * Who has access to the wedding and what they may do in it, managed by its
 * admins. Accounts aren't planning data: their changes don't go into the
 * history that everyone reads, and undoing one could bring a password back.
 *
 * Accounts themselves are the master account's to manage: only it adds someone
 * by username or replaces a password. Any other admin lets people in with an
 * invite link (features/weddings/server/invites.ts), and so never learns who else has an
 * account. Removing someone takes them out of this wedding; their account stays.
 */

type Millis = number | string | null;
type Row = Omit<Member, "owner" | "last_login_at" | "temp_password_expires_at"> & {
  created_by: number | null;
  last_login_at: Millis;
  temp_password_expires_at: Millis;
};

const millis = (value: Millis) => (value === null ? null : Number(value));

const isOwner = (row: Row) => row.id === row.created_by;

const toApi = ({ created_by, ...row }: Row): Member => ({
  ...row,
  owner: row.id === created_by,
  receipts: receiptsOf(row),
  last_login_at: millis(row.last_login_at),
  temp_password_expires_at: millis(row.temp_password_expires_at),
});

export const OWNER_STAYS = "The wedding's owner stays its admin";

export function requireAdmin(): void {
  if (!currentActor().admin) throw new HttpError(403, "Only an admin can manage members");
}

function requireMaster(): void {
  if (!currentActor().master)
    throw new HttpError(403, "Only the master account can do this. Invite people with a link");
}

export function checkReceipts({ role, receipts }: MemberChange): void {
  if (role === "viewer" && receipts === "manage") throw new HttpError(422, "A view-only account can only see receipts");
}

/** The members of the wedding that is open; `id` is the account's. */
const members = (db: DB) =>
  db
    .selectFrom("event_members")
    .innerJoin("users", "users.id", "event_members.user_id")
    .select([
      "users.id",
      "users.username",
      "event_members.role",
      "event_members.receipts",
      "users.last_login_at",
      "users.temp_password_expires_at",
    ])
    .select((eb) =>
      eb
        .selectFrom("events")
        .select("created_by")
        .whereRef("events.id", "=", "event_members.event_id")
        .as("created_by"),
    )
    .where("event_members.event_id", "=", currentEventId());

async function findMember(db: DB, id: number): Promise<Row> {
  const row = await members(db).where("users.id", "=", id).executeTakeFirst();
  if (!row) throw new HttpError(404, "Member not found");
  return row;
}

export async function listMembers(db: DB): Promise<Member[]> {
  requireAdmin();
  return (await members(db).orderBy("users.username").execute()).map(toApi);
}

/** Adds someone who has an account, once the master account says it is the person they mean. */
async function addExisting(
  db: DB,
  account: { id: number },
  { role, receipts, existing_account }: NewMember,
): Promise<AddedMember> {
  if (await members(db).where("users.id", "=", account.id).executeTakeFirst())
    throw new HttpError(409, "They are already a member of this wedding");
  if (!existing_account) throw new HttpError(409, EXISTING_ACCOUNT_MESSAGE);
  await db
    .insertInto("event_members")
    .values({ event_id: currentEventId(), user_id: account.id, role, receipts, created_at: Date.now() })
    .execute();
  return { member: toApi(await findMember(db, account.id)), password: null };
}

/** Adds someone by username: a new account gets a temporary password, which only this answer tells. For the master account. */
export async function addMember(db: DB, input: NewMember): Promise<AddedMember> {
  requireMaster();
  checkReceipts(input);
  const username = usernameSchema.parse(input.username);
  const account = await db.selectFrom("users").select("id").where("username", "=", username).executeTakeFirst();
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
  if (id === currentActor().userId && role !== current.role)
    throw new HttpError(409, "You can't change your own access");
  if (isOwner(current) && role !== current.role) throw new HttpError(409, OWNER_STAYS);
  checkReceipts({ role, receipts: change.receipts });
  const receipts = change.receipts ?? current.receipts;
  await db
    .updateTable("event_members")
    .set({ role, receipts })
    .where("user_id", "=", id)
    .where("event_id", "=", currentEventId())
    .execute();
  return toApi({ ...current, role, receipts });
}

/**
 * Hands the wedding over to another member. The owner before stays an admin
 * and can leave; only the new owner can hand it back. When the owner's account
 * is gone, any admin says who comes next; the master account always may, also
 * past the limit of the member it goes to (wedding-limit.ts).
 */
export async function handOver(db: DB, id: number): Promise<Member[]> {
  requireAdmin();
  const { userId, master } = currentActor();
  await db.transaction().execute(async (trx) => {
    const next = await findMember(trx, id);
    if (!master && next.created_by !== null && next.created_by !== userId)
      throw new HttpError(403, "Only the wedding's owner can hand it over");
    if (id === userId) throw new HttpError(409, "Choose someone else to hand the wedding over to");
    if (next.temp_password_expires_at !== null)
      throw new HttpError(409, "They have to sign in and choose their own password first");
    await checkMayReceive(trx, id);
    await giveWedding(trx, currentEventId(), id);
  });
  return listMembers(db);
}

/** Replaces a lost password with a temporary one and signs them out everywhere. For the master account. */
export async function resetMemberPassword(db: DB, id: number): Promise<MemberPassword> {
  requireMaster();
  if (id === currentActor().userId) throw new HttpError(409, "Change your own password in Settings");
  const { username } = await findMember(db, id);
  const password = temporaryPassword();
  await setPassword(db, username, password, { expiresAt: Date.now() + TEMP_PASSWORD_MS });
  return { member: toApi(await findMember(db, id)), password };
}

/** Takes someone out of the wedding. Their account and what they changed in the plan stay. */
export async function removeMember(db: DB, id: number): Promise<{ ok: true }> {
  requireAdmin();
  if (id === currentActor().userId) throw new HttpError(409, "You can't remove your own account");
  if (isOwner(await findMember(db, id))) throw new HttpError(409, OWNER_STAYS);
  await db.deleteFrom("event_members").where("user_id", "=", id).where("event_id", "=", currentEventId()).execute();
  return { ok: true };
}
