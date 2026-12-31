import { isCouple } from "@/features/guests/model/pairs";
import { api, type ApiRecord } from "@/shared/client/api";

import { GIFT_FIELDS } from "@/shared/domain/gifts";

import type { FormRules, FormState, Subject } from "../model/editor/form-state";
import { guestFacts, newPairing } from "../model/editor/pairing";
import { beforePairing, changesOf, onlyChanged, payloadOf } from "../model/editor/payload";
import { personPayload } from "../model/editor/values";
import type { AddOnce } from "../model/add-once";

const patch = (path: string, body: unknown) => api<ApiRecord>(path, { method: "PATCH", body });

/** Pairs a guest with whoever was picked or typed in; true when it did. */
async function pair(guestId: number, form: FormState): Promise<boolean> {
  const pairing = newPairing(form);
  if (!pairing) return false;
  const body = pairing.new_partner ? { new_partner: personPayload(pairing.new_partner) } : pairing;
  await patch(`/api/v1/guests/${guestId}/partner`, body);
  return true;
}

/** A form being saved: what is in it now, and what was in it when it opened. */
interface Filled {
  form: FormState;
  opened: FormState;
  rules: FormRules;
}

const withoutGift = (changes: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(changes).filter(([name]) => !GIFT_FIELDS.some((field) => field === name)));

/** Saves what changed in a record; one with nothing new stays as it is. */
async function patchChanges(path: string, record: ApiRecord, changes: Record<string, unknown>): Promise<ApiRecord> {
  return Object.keys(changes).length > 0 ? patch(path, changes) : record;
}

/** Saves the form (null: see AddOnce), with a guest's plus-one before the guest and the other half of the couple after. */
export async function saveRecord(
  subject: Subject,
  { form, opened, rules }: Filled,
  addOnce: AddOnce,
): Promise<ApiRecord | null> {
  const { config, record } = subject;
  const payload = payloadOf(subject, form, rules);
  if (!record) return addOnce(config.endpoint, payload);

  const path = `${config.endpoint}/${record.id}`;
  let changes = changesOf(subject, form, opened, rules);
  const { guest, partner } = guestFacts(subject, form);
  if (guest && !partner) {
    const first = beforePairing(subject, form, payload);
    if (first) await patch(path, first);
    // Paired, the gift is the two of them's together: this form's amount would overwrite it.
    if (await pair(guest.id, form)) changes = withoutGift(changes);
  }
  const saved = await patchChanges(path, record, changes);
  if (guest && partner && isCouple(guest.guest_type)) {
    const theirs = onlyChanged(personPayload(form.coupleValues), personPayload(opened.coupleValues));
    await patchChanges(`/api/v1/guests/${partner.id}`, partner, theirs);
  }
  return saved;
}
