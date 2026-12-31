import type { DB } from "@/server/db";
import { inDayOrder } from "@/shared/domain/day-order";
import { type Ceremony, type InvitationDesign, MAX_COUPLE_NAMES } from "@/shared/domain/enums";
import type { InvitationInput, QuestionsPhone } from "@/shared/domain/schemas/appearance";

import type { EventDetails, Place } from "./event";
import { changeRow, type Executor, findRow } from "./event-row";

/** What a guest's link opens with: the drawing, and the words the couple put on it. */
export interface InvitationCard {
  design: InvitationDesign;
  names: string;
  message: string | null;
}

/** The couple's names from the guest list, once both are there. */
export async function coupleOnTheList(db: Executor): Promise<string | null> {
  const couple = await db
    .selectFrom("guests")
    .select(["name", "guest_type"])
    .where("guest_type", "in", ["bride", "groom"])
    .orderBy("guest_type")
    .orderBy("id")
    .execute();
  return couple.length === 2 ? couple.map((guest) => guest.name).join(" & ") : null;
}

/** The names to start the invitation from: those on the guest list, when they fit on it. */
async function suggestedNames(db: Executor): Promise<string | null> {
  const names = await coupleOnTheList(db);
  return names && names.length <= MAX_COUPLE_NAMES ? names : null;
}

/** The invitation as set up; `design` is null while links open the form directly. */
export async function getInvitationSettings(
  db: Executor,
): Promise<InvitationInput & QuestionsPhone & { suggested_names: string | null; event_date: string | null }> {
  const row = await findRow(db);
  return {
    design: row?.invitation_design ?? null,
    names: row?.invitation_names ?? null,
    message: row?.invitation_message ?? null,
    phone: await questionsPhone(db),
    suggested_names: await suggestedNames(db),
    event_date: row?.event_date ?? null,
  };
}

/** The invitation guests see, or null when there is none. */
export async function getInvitationCard(db: Executor): Promise<InvitationCard | null> {
  const row = await findRow(db);
  if (!row?.invitation_design || !row.invitation_names) return null;
  return { design: row.invitation_design, names: row.invitation_names, message: row.invitation_message };
}

export async function saveInvitationSettings(
  db: DB,
  input: InvitationInput,
): Promise<InvitationInput & { change_id: number | null }> {
  const values = { invitation_design: input.design, invitation_names: input.names, invitation_message: input.message };
  const change_id = await db.transaction().execute((trx) => changeRow(trx, values, "Changed the guests' invitation"));
  return { ...input, change_id };
}

/** The phone on every link, for questions; null when the couple wrote none. */
export const questionsPhone = async (db: Executor): Promise<string | null> =>
  (await findRow(db))?.questions_phone ?? null;

export async function saveQuestionsPhone(
  db: DB,
  { phone }: QuestionsPhone,
): Promise<QuestionsPhone & { change_id: number | null }> {
  const values = { questions_phone: phone };
  const change_id = await db
    .transaction()
    .execute((trx) => changeRow(trx, values, "Changed the phone for guests' questions"));
  return { phone, change_id };
}

/** What a guest sees of one place on their invitation. */
export interface InvitationPlace extends Place {
  kind: "restaurant" | Ceremony;
  date: string | null;
  time: string | null;
}

/**
 * The places on an invitation, in the order of the day: City Hall and church
 * (only when someone on the invitation attends and the ceremony is set up) and
 * the party, which comes last as long as the hours don't say otherwise. A ceremony without its own date takes the event date.
 */
export function invitationPlaces(event: EventDetails, attends: Record<Ceremony, boolean>): InvitationPlace[] {
  const places: InvitationPlace[] = [];
  for (const kind of ["city_hall", "church"] as const) {
    const ceremony = event[kind];
    const set = ceremony.venue_id != null || ceremony.date != null || ceremony.time != null;
    if (!attends[kind] || !set) continue;
    places.push({
      kind,
      date: ceremony.date ?? event.event_date,
      time: ceremony.time,
      location_name: ceremony.location_name,
      location_address: ceremony.location_address,
      location_url: ceremony.location_url,
    });
  }
  places.push({
    kind: "restaurant",
    date: event.event_date,
    time: event.event_time,
    location_name: event.location_name,
    location_address: event.location_address,
    location_url: event.location_url,
  });
  return inDayOrder(places);
}
