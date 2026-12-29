import type { Executor } from "../guest-store";
import { findLinkedGuest } from "../guest-store";
import { attends, ceremonyAnswerOf, toGuest, type Guest } from "../guest-model";
import { CEREMONIES, requiresConfirmedRsvp } from "@/shared/domain/enums";

/*
 * Each invitation (a guest, plus their partner if they have one) can get a
 * private link /rsvp/<token>. The token is 128 random bits; whoever holds the
 * link can answer for everyone on that invitation, and nothing else.
 *
 * Each person invited on the link answers for themselves: both come, one of
 * them, or nobody. A linked pair always shares one answer, so when only one
 * of them comes they are unlinked: the other is marked "no" and stays on the
 * link through `rsvp_group_id` (the id of the guest holding the link). The one who comes alone may
 * name a plus-one of their own there (`added_by_rsvp`), who is deleted again
 * when dropped; a partner the couple added is never deleted by the link.
 * When both come again they are linked again, the holder bringing the other.
 */

export interface FoundInvitation {
  holder: Guest;
  /** Everyone on the invitation (the holder first), the plus-one named on the link included. */
  members: Guest[];
}

/**
 * Whoever answered apart from the holder's pair, with the plus-one they named
 * on this link. A partner the couple paired them with by hand is not on this
 * link (pairing by hand also takes them off it).
 */
async function answeredApart(db: Executor, holder: Guest): Promise<Guest[]> {
  const rows = await db.selectFrom("guests").selectAll().where("rsvp_group_id", "=", holder.id).orderBy("id").execute();
  const guests = rows.map(toGuest).filter(({ guest_type }) => !requiresConfirmedRsvp(guest_type));
  const withTheirs: Guest[] = [];
  for (const guest of guests) {
    const linked = await findLinkedGuest(db, guest);
    withTheirs.push(guest, ...(linked?.added_by_rsvp ? [linked] : []));
  }
  return withTheirs;
}

/** Who is on the invitation behind a link, or null when it doesn't open. */
export async function findInvitation(db: Executor, token: string): Promise<FoundInvitation | null> {
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) return null;
  const row = await db.selectFrom("guests").selectAll().where("rsvp_token", "=", token).executeTakeFirst();
  // A link made before the guest became bride, groom or godparent no longer opens.
  if (!row || requiresConfirmedRsvp(row.guest_type)) return null;
  const holder = toGuest(row);
  const linked = await findLinkedGuest(db, holder);
  const everyone = [holder, ...(linked ? [linked] : []), ...(await answeredApart(db, holder))];
  return { holder, members: [...new Map(everyone.map((guest) => [guest.id, guest])).values()] };
}

/** The people invited on the link: everyone but a plus-one named there. */
export const invitedMembers = ({ holder, members }: FoundInvitation): Guest[] =>
  members.filter((guest) => guest.id === holder.id || !guest.added_by_rsvp);

/** The plus-one named on the link, with the invited guest who brings them. */
export function rsvpPlusOne(found: FoundInvitation): { guest: Guest; with: Guest } | null {
  const invited = invitedMembers(found);
  const pairs = found.members
    .filter((guest) => !invited.includes(guest))
    .flatMap((guest) => {
      const bringer = invited.find((member) => member.partner_id === guest.id || guest.partner_id === member.id);
      return bringer ? [{ guest, with: bringer }] : [];
    });
  return pairs[0] ?? null;
}

/** The guest said yes to the party or to a ceremony they are invited to. */
export const isComingAnywhere = (guest: Guest): boolean =>
  guest.rsvp_status === "yes" ||
  CEREMONIES.some((ceremony) => attends(guest, ceremony) && ceremonyAnswerOf(guest, ceremony) === "yes");
