/** The guests of a pasted list as they are shown before they are added: which are ticked, and why some aren't. */
import type { Guest } from "@/shared/domain/records";
import type { ImportedGuest } from "@/shared/domain/schemas/guest-import";
import { choiceLabel } from "@/features/records/model/choices";
import { t, tn } from "@/shared/i18n";

import { foldText } from "@/shared/domain/search";
import { namesakes } from "../namesakes";
import { looksTooShort } from "../phone-numbers";
import type { ReadGuest } from "./read-list";

export interface PreviewRow extends ReadGuest {
  /** What to look at before adding them. */
  warnings: string[];
  ticked: boolean;
}

const namesOf = ({ name, partner }: ImportedGuest) => [name, ...(partner ? [partner.name] : [])];

/** Somebody who seems to be there twice isn't ticked, until the planner says that they are somebody else. */
export function previewOf(
  read: ReadGuest[],
  onList: ReadonlyArray<Pick<Guest, "name">>,
  picked: ReadonlyMap<number, boolean>,
): PreviewRow[] {
  const above = new Set<string>();
  return read.map((row) => {
    const names = namesOf(row.guest).filter(Boolean);
    const known = namesakes(names, onList);
    const repeated = names.filter((name) => above.has(foldText(name)));
    names.forEach((name) => above.add(foldText(name)));
    const twice = [
      ...(known.length > 0 ? [t("Already on the list: {names}", { names: known.join(", ") })] : []),
      ...(repeated.length > 0 ? [t("Twice in what you pasted: {names}", { names: repeated.join(", ") })] : []),
    ];
    const short = looksTooShort(row.guest.phone ?? "") ? [t("The phone number seems to miss some digits.")] : [];
    return {
      ...row,
      warnings: [...twice, ...short],
      ticked: row.problem === null && (picked.get(row.line) ?? twice.length === 0),
    };
  });
}

/** What the list says about a guest, on one line. */
export function detailsOf({ guest_type, guest_side, menu_type, rsvp_status, ...guest }: ImportedGuest): string {
  return [
    choiceLabel("guest_type", guest_type),
    choiceLabel("guest_side", guest_side),
    menu_type === "vegetarian" && choiceLabel("menu_type", menu_type),
    guest.children_count > 0 && tn(guest.children_count, "{n} child", "{n} children"),
    rsvp_status !== "pending" && choiceLabel("rsvp_status", rsvp_status),
    guest.phone,
    guest.diet,
    guest.notes,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** The people in these rows, plus-ones included. */
export const peopleIn = (rows: readonly PreviewRow[]) => rows.flatMap(({ guest }) => namesOf(guest)).length;
