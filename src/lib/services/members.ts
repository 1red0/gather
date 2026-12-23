import { currentActor } from "@/lib/audit";
import { hashPassword } from "@/lib/auth/password";
import { deleteUser, setPassword, TEMP_PASSWORD_MS, temporaryPassword, usernameSchema } from "@/lib/auth/users";
import type { DB } from "@/lib/db";
import { receiptsOf, type Member, type MemberChange, type MemberPassword, type NewMember } from "@/lib/domain/members";
import { HttpError } from "@/lib/errors";

/*
 * Who has an account and what they may do, managed by the admins. Accounts aren't planning data: their changes don't go into the
 * history that everyone reads, and undoing one could bring a password back.
 */

const COLUMNS = ["id", "username", "role", "receipts", "last_login_at", "temp_password_expires_at"] as const;

type Millis = number | string | null;
type Row = Omit<Member, "last_login_at" | "temp_password_expires_at"> & { last_login_at: Millis; temp_password_expires_at: Millis };

const millis = (value: Millis) => (value === null ? null : Number(value));

const toApi = (row: Row): Member => ({
  ...row,
  receipts: receiptsOf(row),
  last_login_at: millis(row.last_login_at),
  temp_password_expires_at: millis(row.temp_password_expires_at),
});

function requireAdmin(): void {
  if (!currentActor().admin) throw new HttpError(403, "Only an admin can manage members");
}

function checkReceipts({ role, receipts }: MemberChange): void {
  if (role === "viewer" && receipts === "manage") throw new HttpError(422, "A view-only account can only see receipts");
}

async function findMember(db: DB, id: number): Promise<Row> {
  const row = await db.selectFrom("users").select(COLUMNS).where("id", "=", id).executeTakeFirst();
  if (!row) throw new HttpError(404, "Member not found");
  return row;
}

export async function listMembers(db: DB): Promise<Member[]> {
  requireAdmin();
  return (await db.selectFrom("users").select(COLUMNS).orderBy("username").execute()).map(toApi);
}

/** Adds an account with a temporary password, which only this answer tells. */
export async function addMember(db: DB, input: NewMember): Promise<MemberPassword> {
  requireAdmin();
  checkReceipts(input);
  const username = usernameSchema.parse(input.username);
  const password = temporaryPassword();
  const passwordHash = await hashPassword(password);
  if (await db.selectFrom("users").select("id").where("username", "=", username).executeTakeFirst()) {
    throw new HttpError(409, "This username is already taken");
  }
  const now = Date.now();
  const row = await db
    .insertInto("users")
    .values({ username, password_hash: passwordHash, created_at: now, role: input.role, receipts: input.receipts, temp_password_expires_at: now + TEMP_PASSWORD_MS })
    .returning(COLUMNS)
    .executeTakeFirstOrThrow();
  return { member: toApi(row), password };
}

export async function updateMember(db: DB, id: number, change: MemberChange): Promise<Member> {
  requireAdmin();
  const current = await findMember(db, id);
  const role = change.role ?? current.role;
  // Whoever makes the change stays an admin, so there always is one.
  if (id === currentActor().userId && role !== current.role) throw new HttpError(409, "You can't change your own access");
  checkReceipts({ role, receipts: change.receipts });
  const receipts = change.receipts ?? current.receipts;
  await db.updateTable("users").set({ role, receipts }).where("id", "=", id).execute();
  return toApi({ ...current, role, receipts });
}

/** Replaces a lost password with a temporary one and signs them out everywhere. */
export async function resetMemberPassword(db: DB, id: number): Promise<MemberPassword> {
  requireAdmin();
  if (id === currentActor().userId) throw new HttpError(409, "Change your own password in Settings");
  const { username } = await findMember(db, id);
  const password = temporaryPassword();
  await setPassword(db, username, password, Date.now() + TEMP_PASSWORD_MS);
  return { member: toApi(await findMember(db, id)), password };
}

/** Deletes the account and signs it out. What they changed in the plan stays. */
export async function removeMember(db: DB, id: number): Promise<{ ok: true }> {
  requireAdmin();
  if (id === currentActor().userId) throw new HttpError(409, "You can't remove your own account");
  await deleteUser(db, (await findMember(db, id)).username);
  return { ok: true };
}
