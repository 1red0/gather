/** Who the guest list names, and in what order. */
import { statusOf } from "./children-report";
import { choiceLabel } from "@/features/records/model/choices";
import { isCouple, isSpecialGuest } from "./pairs";
import { buildParties, childrenOf } from "@/features/seating/model/seating";
import type { Guest, ShownGuest } from "@/shared/domain/records";
import { locale, tn } from "@/shared/i18n";
import { clean } from "@/shared/pdf/words";

export interface ListedGuest {
  name: string;
  /** Bride or groom, and the children who come with them. */
  note: string | null;
  /** Their table's number, once they are seated. */
  table: number | null;
}

const ROLE_ORDER = ["groom", "bride", "godparent"];
const role = (guest: Guest) => ROLE_ORDER.indexOf(guest.guest_type);

/** Each guest's table number; plus-ones sit where their guest does. */
function tableNumbers(guests: ShownGuest[]): Map<number, number | null> {
  return new Map(
    buildParties(guests).flatMap(({ tableId, holder, members }) => {
      const table = tableId == null ? null : (holder.table_number ?? tableId);
      return members.map((member) => [member.id, table] as const);
    }),
  );
}

function noteOf(guest: Guest): string | null {
  const children = childrenOf(guest);
  const notes = [
    isCouple(guest.guest_type) ? choiceLabel("guest_type", guest.guest_type) : null,
    children ? tn(children, "+{n} child", "+{n} children") : null,
  ];
  return notes.filter(Boolean).join(" · ") || null;
}

/** Who is on the list: the groom, the bride and the godparents, then everyone else by name. */
export function buildGuestList(guests: ShownGuest[]) {
  const tables = tableNumbers(guests);
  const collator = new Intl.Collator(locale());
  const listed = guests
    .filter((guest) => statusOf(guest) !== "no")
    .sort((a, b) => collator.compare(clean(a.name), clean(b.name)));
  const entry = (guest: Guest): ListedGuest => ({
    name: clean(guest.name),
    note: noteOf(guest),
    table: tables.get(guest.id) ?? null,
  });
  return {
    listed,
    weddingParty: listed
      .filter((guest) => isSpecialGuest(guest.guest_type))
      .sort((a, b) => role(a) - role(b))
      .map(entry),
    others: listed.filter((guest) => !isSpecialGuest(guest.guest_type)).map(entry),
  };
}
