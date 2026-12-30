import { childrenOf } from "@/features/seating/model/seating";
import { refusalText } from "@/shared/client/error-text";
import { MAX_CHILDREN } from "@/shared/domain/enums";
import { t } from "@/shared/i18n";

import type { FormState } from "./form-state";
import { bothBecomeGodparents } from "./guest-rules";
import type { GuestFacts } from "./pairing";

/** The table the two will sit at, as the form is now: this guest's own, or else the other's. */
function sharedTable({ values }: FormState, { guest, picked }: GuestFacts): string {
  const [now, stored] = [String(values.table_id ?? ""), String(guest?.table_id ?? "")];
  return now === stored ? now || String(picked?.table_id ?? "") : now;
}

/** Who changes tables when the two are paired. */
function seatHint(form: FormState, facts: GuestFacts): string | undefined {
  const { guest, picked } = facts;
  const shared = sharedTable(form, facts);
  if (!guest || !picked || !shared) return undefined;
  if (picked.table_id !== null && String(picked.table_id) !== shared)
    return t("{name} moves to {other}'s table.", { name: picked.name, other: guest.name });
  if (!form.values.table_id) return t("{name} moves to {other}'s table.", { name: guest.name, other: picked.name });
  return undefined;
}

/** What picking this guest as plus-one means: why the two can't be a pair, or what changes for them. */
export function pickedHint(form: FormState, facts: GuestFacts): string | undefined {
  const { guest, picked, special } = facts;
  if (!guest || !picked) return undefined;
  const total = form.childMenus.length + childrenOf(picked);
  if (total > MAX_CHILDREN) return refusalText({ code: "tooManyChildren", values: { total, most: MAX_CHILDREN } });
  if (special !== (picked.guest_type === "godparent")) return bothBecomeGodparents();
  return seatHint(form, facts);
}
