import { refuse } from "@/shared/errors";
import { currentActor, currentEventId } from "@/server/actor";
import { hashPassword } from "@/server/auth/password";
import { giveWedding } from "@/server/auth/memberships";
import { insertAccount } from "@/server/auth/new-accounts";
import { setPassword } from "@/server/auth/change-password";
import { TEMP_PASSWORD_MS, temporaryPassword } from "@/server/auth/temporary-password";
import { usernameSchema } from "@/server/auth/identity-fields";
import type { DB } from "@/server/db";
import {
  budgetOf,
  receiptsOf,
  type AddedMember,
  type Member,
  type MemberChange,
  type MemberPassword,
  type NewMember,
} from "@/shared/domain/members";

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
  budget: budgetOf(row),
  last_login_at: millis(row.last_login_at),
  temp_password_expires_at: millis(row.temp_password_expires_at),
});

export function requireAdmin(): void {
  if (!currentActor().admin) throw refuse(403, "adminOnlyMembers");
}

function requireMaster(): void {
  if (!currentActor().master) throw refuse(403, "masterOnlyAdding");
}

export function checkReceipts({ role, receipts }: MemberChange): void {
  if (role === "viewer" && receipts === "manage") throw refuse(422, "viewerSeesReceipts");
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
      "event_members.budget",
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
  if (!row) throw refuse(404, "memberNotFound");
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
  { role, receipts, budget, existing_account }: NewMember,
): Promise<AddedMember> {
  if (await members(db).where("users.id", "=", account.id).executeTakeFirst()) throw refuse(409, "alreadyMember");
  if (!existing_account) throw refuse(409, "usernameHasAccount");
  await db
    .insertInto("event_members")
    .values({ event_id: currentEventId(), user_id: account.id, role, receipts, budget, created_at: Date.now() })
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
  if (input.existing_account) throw refuse(404, "noSuchUsername");
  const password = temporaryPassword();
  const password_hash = await hashPassword(password);
  const id = await insertAccount(
    db,
    { username, password_hash, temp_password_expires_at: Date.now() + TEMP_PASSWORD_MS },
    { event_id: currentEventId(), role: input.role, receipts: input.receipts, budget: input.budget },
  );
  return { member: toApi(await findMember(db, id)), password };
}

export async function updateMember(db: DB, id: number, change: MemberChange): Promise<Member> {
  requireAdmin();
  const current = await findMember(db, id);
  const role = change.role ?? current.role;
  // Whoever makes the change stays an admin, so there always is one.
  if (id === currentActor().userId && role !== current.role) throw refuse(409, "ownAccessStays");
  if (isOwner(current) && role !== current.role) throw refuse(409, "ownerStaysAdmin");
  checkReceipts({ role, receipts: change.receipts });
  const access = {
    role,
    receipts: change.receipts ?? current.receipts,
    budget: change.budget ?? current.budget,
  };
  await db
    .updateTable("event_members")
    .set(access)
    .where("user_id", "=", id)
    .where("event_id", "=", currentEventId())
    .execute();
  return toApi({ ...current, ...access });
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
    if (!master && next.created_by !== null && next.created_by !== userId) throw refuse(403, "ownerOnlyHandOver");
    if (id === userId) throw refuse(409, "handOverToOther");
    if (next.temp_password_expires_at !== null) throw refuse(409, "theyChoosePassword");
    await checkMayReceive(trx, id);
    await giveWedding(trx, currentEventId(), id);
  });
  return listMembers(db);
}

/** Replaces a lost password with a temporary one and signs them out everywhere. For the master account. */
export async function resetMemberPassword(db: DB, id: number): Promise<MemberPassword> {
  requireMaster();
  if (id === currentActor().userId) throw refuse(409, "ownPasswordInSettings");
  const { username } = await findMember(db, id);
  const password = temporaryPassword();
  await setPassword(db, username, password, { expiresAt: Date.now() + TEMP_PASSWORD_MS });
  return { member: toApi(await findMember(db, id)), password };
}

/** Takes someone out of the wedding. Their account and what they changed in the plan stay. */
export async function removeMember(db: DB, id: number): Promise<{ ok: true }> {
  requireAdmin();
  if (id === currentActor().userId) throw refuse(409, "ownAccountStays");
  if (isOwner(await findMember(db, id))) throw refuse(409, "ownerStaysAdmin");
  await db.deleteFrom("event_members").where("user_id", "=", id).where("event_id", "=", currentEventId()).execute();
  return { ok: true };
}
