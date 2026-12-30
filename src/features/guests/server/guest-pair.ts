import { refuse } from "@/shared/errors";
import { isCoupleType, type RsvpStatus } from "@/shared/domain/enums";

import type { Guest } from "./guest-model";

/*
 * What two guests share once they are a pair:
 *
 * - The bride and groom are created as a pair, are each other's plus-one,
 *   have side "none", and can't be unpaired.
 * - A plus-one is another guest row. The guest who brings them holds
 *   `partner_id`; the plus-one follows the guest's type and side.
 * - A pair has one answer: the one the couple picked when the two differ, else
 *   a yes or a no before "pending", else the guest's. Whoever changes theirs
 *   takes over the other's answers for the ceremonies too.
 * - A pair sits together: at the guest's table, or the plus-one's when the
 *   guest has none.
 * - A plus-one always follows their guest to the church and City Hall:
 *   pairing two guests ticks both for any ceremony either was ticked for.
 * - A pair gives one gift, recorded on the guest who brings the plus-one.
 *   Linking moves the plus-one's amount onto that guest (added to theirs);
 *   while linked the plus-one has none. Once unlinked, each can have one.
 *   The bride and groom don't give gifts, so none can be recorded on them.
 */

/** The gift of both, on the guest who brings the plus-one. */
const giftsOf = (holder: Guest, plusOne: Guest) =>
  plusOne.gift_amount === null ? holder.gift_amount : (holder.gift_amount ?? 0) + plusOne.gift_amount;

type Answers = Pick<Guest, "rsvp_status" | "church_answer" | "city_hall_answer">;

/** Whose answer the pair keeps: the one asked for, else a real one before "pending". */
export function answersFrom(guest: Guest, partner: Guest, kept?: RsvpStatus): Guest {
  if (kept === undefined) return guest.rsvp_status === "pending" ? partner : guest;
  const giver = [guest, partner].find(({ rsvp_status }) => rsvp_status === kept);
  if (!giver) throw refuse(409, "answerChangedSince");
  return giver;
}

/** Everyone keeps their own answers for the ceremonies as long as their main one stays. */
const withAnswer = (one: Guest, { rsvp_status, church_answer, city_hall_answer }: Answers): Answers =>
  one.rsvp_status === rsvp_status ? one : { rsvp_status, church_answer, city_hall_answer };

const godparentsSide = (guest: Guest, partner: Guest) =>
  guest.guest_type === "godparent" ? guest.guest_side : partner.guest_side;

/**
 * Both as a pair: `guest` brings the plus-one, `partner` follows them. The table
 * is for the wedding party only; `kept` is the answer picked for the two of them.
 */
export function asPair(
  guest: Guest,
  partner: Guest,
  weddingPartyTableId: number | null,
  kept?: RsvpStatus,
): [Guest, Guest] {
  const types = [guest.guest_type, partner.guest_type];
  const ceremonies = {
    attends_church: guest.attends_church || partner.attends_church,
    attends_city_hall: guest.attends_city_hall || partner.attends_city_hall,
  };
  if (types.includes("bride") && types.includes("groom")) {
    const couple = { ...ceremonies, plus_one: true, guest_side: "none", rsvp_status: "yes" } as const;
    return [
      { ...guest, ...couple, partner_id: partner.id },
      { ...partner, ...couple, partner_id: guest.id, table_id: weddingPartyTableId },
    ];
  }
  if (types.some(isCoupleType)) throw refuse(422, "couplePairOnly");

  const shared = types.includes("godparent")
    ? ({
        guest_type: "godparent",
        guest_side: godparentsSide(guest, partner),
        rsvp_status: "yes",
        table_id: weddingPartyTableId,
      } as const)
    : {
        guest_type: guest.guest_type,
        guest_side: guest.guest_side,
        table_id: guest.table_id ?? partner.table_id,
      };
  const answers = answersFrom(guest, partner, kept);
  return [
    {
      ...guest,
      ...withAnswer(guest, answers),
      ...shared,
      ...ceremonies,
      plus_one: true,
      partner_id: partner.id,
      gift_amount: giftsOf(guest, partner),
    },
    {
      ...partner,
      ...withAnswer(partner, answers),
      ...shared,
      ...ceremonies,
      plus_one: false,
      partner_id: null,
      gift_amount: null,
    },
  ];
}
