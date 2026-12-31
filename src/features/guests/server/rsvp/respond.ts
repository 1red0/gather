import { refuse } from "@/shared/errors";
import { currentEventId } from "@/server/actor";
import { snapshot } from "@/server/audit/snapshots";
import type { DB } from "@/server/db";
import { forgetGoneGuests } from "@/server/db/forget-guests";
import type { InvitationResponse } from "@/shared/domain/schemas/rsvp";

import { changedChildMenus, ensureChildrenFit } from "../guest-children";
import { guestRefs, recordGuestChange } from "../guest-history";
import type { Guest } from "../guest-model";
import { applyRsvp, setCeremonyAnswer } from "../guest-rsvp";
import { childrenColumns, getGuest, setOnGuests, type Executor } from "../guest-store";
import { arrangeCompanions, type WhoComes } from "./companions";
import { ceremoniesIn, toInvitation, type Invitation } from "./invitation";
import { findInvitation, invitedMembers, isComingAnywhere, rsvpPlusOne, type FoundInvitation } from "./invited";

const ids = (guests: Guest[]) => guests.map(({ id }) => id);

function ensureInTime({ can_change, answered }: Invitation): void {
  if (can_change) return;
  throw refuse(409, answered ? "rsvpClosed" : "rsvpTooLate");
}

/** Two people may have the same link open: the later answer never replaces one its sender hasn't seen. */
function ensureSeen({ answered, responded_at }: Invitation, { seen_responded_at: seen }: InvitationResponse): void {
  if (seen === undefined || !answered || seen === responded_at) return;
  throw refuse(409, "rsvpAnsweredMeanwhile");
}

/** A second answer to the same link waits here for the first, so that it is checked against it. */
const waitForOthers = (trx: Executor, token: string) =>
  trx.updateTable("guests").set({ rsvp_token: token }).where("rsvp_token", "=", token).execute();

/**
 * Who comes to at least one place: the party, or a ceremony they are invited
 * to. Left out, everyone on the invitation comes; an answer of no everywhere
 * means nobody does.
 */
function whoComes(found: FoundInvitation, invitation: Invitation, response: InvitationResponse): WhoComes {
  const { status, ceremonies, coming: listed, plus_one } = response;
  const invited = invitedMembers(found);
  if (listed?.some((id) => !ids(invited).includes(id))) throw refuse(422, "notOnInvitation");
  const isComing =
    status === "yes" || ceremoniesIn(invitation.places).some((ceremony) => ceremonies[ceremony] === "yes");
  const coming = isComing ? invited.filter(({ id }) => listed?.includes(id) ?? true) : [];
  if (plus_one && coming.length > 1) throw refuse(422, "plusOneOnlyAlone");
  return { coming, away: invited.filter((guest) => !coming.includes(guest)) };
}

/** Opens the link again inside the change, once its guests may be others. */
async function reopen(trx: Executor, token: string): Promise<FoundInvitation> {
  const found = await findInvitation(trx, token);
  if (!found) throw refuse(404, "guestNotFound");
  return found;
}

/** What each of them eats, and what they can't. */
async function saveMenus(trx: Executor, members: Guest[], { menus, diets }: InvitationResponse): Promise<void> {
  const [menuOf, dietOf] = [new Map(Object.entries(menus)), new Map(Object.entries(diets))];
  for (const { id, menu_type, diet } of members) {
    const said = dietOf.get(String(id));
    await setOnGuests(trx, [id], {
      menu_type: menuOf.get(String(id)) ?? menu_type,
      diet: said === undefined ? diet : said,
    });
  }
}

/** The children are counted once, on the first guest who comes (the holder when they do). Returns them when answered. */
async function saveChildren(
  trx: Executor,
  members: Guest[],
  first: Guest | undefined,
  { current, response }: { current: Invitation["children_menus"]; response: InvitationResponse },
) {
  const answered = first ? changedChildMenus(current, response.children, response.children_menus) : [];
  const children = answered ?? current;
  // Two who answered apart and come together again may have too many between them.
  ensureChildrenFit(children.length);
  await setOnGuests(trx, ids(members), childrenColumns([]));
  if (first) await setOnGuests(trx, [first.id], childrenColumns(children));
  return answered ?? [];
}

/** Each ceremony on the invitation gets its own answer (the party's when none is given); whoever doesn't come answers no. */
async function saveCeremonies(trx: Executor, found: FoundInvitation, coming: Guest[], response: InvitationResponse) {
  const plusOneId = rsvpPlusOne(found)?.guest.id;
  const comes = ({ id }: Guest) => id === plusOneId || ids(coming).includes(id);
  const { places } = await toInvitation(trx, found);
  for (const ceremony of ceremoniesIn(places)) {
    const answer = response.ceremonies[ceremony] ?? response.status;
    await setCeremonyAnswer(trx, found.members.filter(comes), ceremony, answer);
    await setCeremonyAnswer(
      trx,
      found.members.filter((guest) => !comes(guest)),
      ceremony,
      "no",
    );
  }
}

function answerText({ coming }: WhoComes, status: InvitationResponse["status"]): string {
  if (!coming.length) return "can't attend";
  return status === "yes" ? "will attend" : "will attend the ceremony only";
}

/** The answer this one replaces, for the history, when it said something else. */
function earlierNote({ answered }: Invitation, members: Guest[], answer: string): string[] {
  if (!answered) return [];
  const toParty = members.some(({ rsvp_status }) => rsvp_status === "yes");
  const earlier = answerText({ coming: members.filter(isComingAnywhere), away: [] }, toParty ? "yes" : "no");
  return earlier === answer ? [] : [`earlier answer: ${earlier}`];
}

const childrenNote = (count: number) => (count ? [`${count} ${count === 1 ? "child" : "children"}`] : []);

/** Saves the message to the couple on the guest who holds the link, and says so for the history. */
async function saveMessage(trx: Executor, holder: Guest, message: string | null | undefined): Promise<string[]> {
  if (message === undefined || message === holder.rsvp_message) return [];
  await setOnGuests(trx, [holder.id], { rsvp_message: message });
  return [message ? "left a message" : "removed their message"];
}

/** Records a guest's answer from their RSVP link; null when the token is unknown. */
export async function respondToInvitation(
  db: DB,
  token: string,
  response: InvitationResponse,
): Promise<Invitation | null> {
  return db.transaction().execute(async (trx) => {
    await waitForOthers(trx, token);
    const found = await findInvitation(trx, token);
    if (!found) return null;
    const invitation = await toInvitation(trx, found);
    ensureInTime(invitation);
    ensureSeen(invitation, response);
    const who = whoComes(found, invitation, response);
    const { coming, away } = who;
    const { holder } = found;

    const before = await snapshot(trx, guestRefs(ids(found.members)));
    // Nobody comes along with someone who doesn't come. A plus-one and
    // children come with them to every place they said yes to.
    const companions = await arrangeCompanions(trx, found, who, response.plus_one);
    const { members } = await reopen(trx, token);
    await saveMenus(trx, members, response);
    const children = await saveChildren(trx, members, coming.at(0), { current: invitation.children_menus, response });
    const messageNotes = await saveMessage(trx, holder, response.message);
    // Each answers for themselves; a plus-one shares the answer of their guest.
    for (const { id } of coming) await applyRsvp(trx, await getGuest(trx, id), response.status);
    for (const { id } of away) await applyRsvp(trx, await getGuest(trx, id), "no");
    await setOnGuests(trx, ids(members), { rsvp_responded_at: Date.now(), rsvp_by_link: 1 });
    await saveCeremonies(trx, await reopen(trx, token), coming, response);

    const answer = answerText(who, response.status);
    const notes = [
      ...childrenNote(children.length),
      ...(coming.length ? away.map(({ name }) => `${name} can't attend`) : []),
      ...companions.notes,
      ...messageNotes,
      ...earlierNote(invitation, found.members, answer),
    ];
    const summary = `${(coming.at(0) ?? holder).name} replied through their RSVP link: ${[answer, ...notes].join("; ")}`;
    await recordGuestChange(trx, { action: "update", entityId: holder.id, summary, before }, [companions.addedId]);
    if (companions.removed) await forgetGoneGuests(trx, currentEventId());
    return toInvitation(trx, await reopen(trx, token));
  });
}
