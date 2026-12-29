import { snapshot } from "@/server/audit/snapshots";
import type { DB } from "@/server/db";
import { HttpError } from "@/server/http";
import { CEREMONY_ANSWER_COLUMN, CEREMONY_COLUMN, requiresConfirmedRsvp, type Ceremony } from "@/shared/domain/enums";
import type { CeremonyGuests } from "@/shared/domain/schemas/guests";

import { guestRefs, recordGuestChange } from "./guest-history";
import { attends, toGuest, type Guest } from "./guest-model";
import { setOnGuests, type Executor } from "./guest-store";

const CEREMONY_NAME: Record<Ceremony, string> = { church: "church", city_hall: "City Hall" };

const allGuests = async (trx: Executor): Promise<Guest[]> =>
  (await trx.selectFrom("guests").selectAll().orderBy("id").execute()).map(toGuest);

/** The listed guests with whoever comes along with them, and the couple and godparents, who always attend. */
function whoAttends(guests: Guest[], listed: Set<number>): Guest[] {
  const broughtBy = new Map(guests.map((guest) => [guest.partner_id, guest.id]));
  const isListed = (id: number | null | undefined) => id != null && listed.has(id);
  return guests.filter(
    ({ id, partner_id, guest_type }) =>
      requiresConfirmedRsvp(guest_type) || isListed(id) || isListed(partner_id) || isListed(broughtBy.get(id)),
  );
}

/**
 * Sets exactly who attends a ceremony: the listed guests and their plus-ones
 * are ticked, all others unticked. The couple and godparents stay ticked either way.
 */
export async function setCeremonyGuests(db: DB, { ceremony, guest_ids }: CeremonyGuests): Promise<Guest[]> {
  return db.transaction().execute(async (trx) => {
    const column = CEREMONY_COLUMN[ceremony];
    const guests = await allGuests(trx);
    const listed = new Set(guest_ids);
    if (guests.filter(({ id }) => listed.has(id)).length < listed.size)
      throw new HttpError(422, "Some of the selected guests do not exist");

    const invited = whoAttends(guests, listed);
    const added = invited.filter((guest) => !attends(guest, ceremony)).map(({ id }) => id);
    const removed = guests.filter((guest) => attends(guest, ceremony) && !invited.includes(guest)).map(({ id }) => id);
    if (added.length || removed.length) {
      const before = await snapshot(trx, guestRefs([...added, ...removed]));
      await setOnGuests(trx, added, { [column]: 1 });
      await setOnGuests(trx, removed, { [column]: 0, [CEREMONY_ANSWER_COLUMN[ceremony]]: null });
      const count = `${invited.length} ${invited.length === 1 ? "guest" : "guests"}`;
      const summary = `Invited ${count} to the ${CEREMONY_NAME[ceremony]} ceremony`;
      await recordGuestChange(trx, { action: "update", entityId: null, summary, before });
    }
    return (await allGuests(trx)).filter((guest) => attends(guest, ceremony));
  });
}
