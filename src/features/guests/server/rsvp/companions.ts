import type { InvitationResponse } from "@/shared/domain/schemas/rsvp";
import { itemAt } from "@/shared/item-at";

import { insertPlusOne, linkGuests } from "../create-guest";
import type { Guest } from "../guest-model";
import { findLinkedGuest, getGuest, setOnGuests, type Executor } from "../guest-store";
import { invitedMembers, rsvpPlusOne, type FoundInvitation } from "./invited";

/** The people invited on a link, by whether they come to at least one place. */
export interface WhoComes {
  coming: Guest[];
  away: Guest[];
}

/** A plus-one named on the link, and who brings them. */
type Named = NonNullable<ReturnType<typeof rsvpPlusOne>>;

/** What changed about who comes with whom, for the history. */
interface Companions {
  notes: string[];
  addedId: number | null;
  /** Whether a guest left the list. */
  removed: boolean;
}

/** Unlinks these guests from each other (the plus-one flag goes with the link). */
const unlinkGuests = (trx: Executor, ids: number[]) => setOnGuests(trx, ids, { partner_id: null, plus_one: 0 });

/**
 * Someone who doesn't come is no longer anyone's plus-one; the couple's
 * pairing is kept when neither of the two comes.
 */
async function separate(trx: Executor, { coming, away }: WhoComes): Promise<void> {
  for (const member of away) {
    const linked = await findLinkedGuest(trx, await getGuest(trx, member.id));
    if (linked && coming.some(({ id }) => id === linked.id)) await unlinkGuests(trx, [member.id, linked.id]);
  }
}

/** Two who answered apart earlier and both come again are linked again: the first (the holder when coming) brings the other. */
async function reunite(trx: Executor, coming: Guest[]): Promise<string[]> {
  if (coming.length !== 2) return [];
  const [first, second] = [await getGuest(trx, itemAt(coming, 0).id), await getGuest(trx, itemAt(coming, 1).id)];
  if ((await findLinkedGuest(trx, first)) ?? (await findLinkedGuest(trx, second))) return [];
  await linkGuests(trx, first, second);
  return [`${first.name} and ${second.name} come together`];
}

/** Whoever is not the holder's partner now stays on the link through the group. */
async function regroup(trx: Executor, found: FoundInvitation): Promise<void> {
  const { holder } = found;
  const linked = await findLinkedGuest(trx, await getGuest(trx, holder.id));
  for (const { id, rsvp_group_id } of invitedMembers(found)) {
    const group = linked?.id === id ? null : holder.id;
    if (id !== holder.id && rsvp_group_id !== group) await setOnGuests(trx, [id], { rsvp_group_id: group });
  }
}

/** What bringing a plus-one changed: a note for the history, and the new guest. */
interface Brought {
  note: string | null;
  addedId: number | null;
}
const NOBODY: Brought = { note: null, addedId: null };

/** Renames the plus-one a guest already named here, or adds the one they name now. */
async function bringPlusOne(
  trx: Executor,
  { id }: Guest,
  { name, menu_type, diet }: NonNullable<InvitationResponse["plus_one"]>,
  named: Guest | undefined,
): Promise<Brought> {
  if (named) {
    await setOnGuests(trx, [named.id], { name, menu_type, ...(diet !== undefined && { diet }) });
    return { note: named.name === name ? null : `plus-one renamed to ${name}`, addedId: null };
  }
  const guest = await getGuest(trx, id);
  const plusOne = await insertPlusOne(trx, guest, {
    name,
    menu_type,
    phone: null,
    diet: diet ?? null,
    added_by_rsvp: true,
  });
  await linkGuests(trx, guest, plusOne);
  return { note: `brings plus-one ${name}`, addedId: plusOne.id };
}

/** The plus-one named on the link leaves the list when nobody, or someone else, brings them now. */
async function dropPlusOne(trx: Executor, { guest, with: bringer }: Named): Promise<string> {
  await unlinkGuests(trx, [guest.id, bringer.id]);
  await trx.deleteFrom("guests").where("id", "=", guest.id).execute();
  return `removed plus-one ${guest.name}`;
}

/** The plus-one named on the link, if this guest is who brings them. */
const broughtBy = (named: Named | null, guest: Guest | undefined) => (named?.with.id === guest?.id ? named : null);

/**
 * Sorts out who comes with whom: drops the plus-one named on the link when
 * they no longer come, separates a pair when only one of them comes, links
 * two separated guests who both come again, and adds or renames the plus-one
 * of the one who comes alone (`wanted`; left out, they stay as they were).
 */
export async function arrangeCompanions(
  trx: Executor,
  found: FoundInvitation,
  who: WhoComes,
  wanted: InvitationResponse["plus_one"],
): Promise<Companions> {
  const alone = who.coming.length === 1 ? who.coming[0] : undefined;
  const named = rsvpPlusOne(found);
  const kept = wanted === null ? null : broughtBy(named, alone);
  const dropped = named && !kept ? await dropPlusOne(trx, named) : null;
  await separate(trx, who);
  const reunited = await reunite(trx, who.coming);
  const brought = alone && wanted ? await bringPlusOne(trx, alone, wanted, kept?.guest) : NOBODY;
  await regroup(trx, found);
  return {
    notes: [dropped, ...reunited, brought.note].filter((note) => typeof note === "string"),
    addedId: brought.addedId,
    removed: dropped !== null,
  };
}
