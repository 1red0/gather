/** Guests as a test adds, reads and answers for them. */
import { at, call, ok } from "./api";

type Fields = Record<string, unknown>;
/** A row as the API answers with it. */
export type Rec = Fields & { id: number };

/** Adds a friend of the bride's, unless the fields say otherwise. */
export const addGuest = async (fields: Fields): Promise<Rec> =>
  ok("guests", "POST", { body: { guest_side: "bride", guest_type: "friend", menu_type: "standard", ...fields } });

export const getGuest = async (id: number) => (await call("guest", "GET", at(id))).body as Rec;
export const allGuests = async () => (await call("guests", "GET", { query: "limit=1000" })).body as Rec[];
export const patchGuest = (id: number, body: Fields) => call("guest", "PATCH", at(id, body));

/** Adds the couple's table and gives its id. */
export const weddingPartyTable = async () =>
  (await ok("tables", "POST", { body: { table_type: "wedding_party" } })).id as number;

/** The token of a guest's RSVP link. */
export const linkFor = async (id: number) => ((await call("rsvpLink", "POST", at(id))).body as { token: string }).token;
export const openLink = async (token: string) => (await call("publicRsvp", "GET", { params: { token } })).body as Rec;
export const answerLink = (token: string, body: Fields) =>
  call("publicRsvp", "POST", { params: { token }, body: { menus: {}, ...body } });
