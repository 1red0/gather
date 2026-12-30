import { isCouple } from "@/features/guests/model/pairs";
import { api, type ApiRecord } from "@/shared/client/api";

import type { FormRules, FormState, Subject } from "../model/editor/form-state";
import { guestFacts, newPairing } from "../model/editor/pairing";
import { beforePairing, payloadOf } from "../model/editor/payload";
import { personPayload } from "../model/editor/values";
import type { AddOnce } from "./useAddOnce";

const patch = (path: string, body: unknown) => api<ApiRecord>(path, { method: "PATCH", body });

/** Pairs a guest with whoever was picked or typed in; true when it did. */
async function pair(guestId: number, form: FormState): Promise<boolean> {
  const pairing = newPairing(form);
  if (!pairing) return false;
  const body = pairing.new_partner ? { new_partner: personPayload(pairing.new_partner) } : pairing;
  await patch(`/api/v1/guests/${guestId}/partner`, body);
  return true;
}

/** Saves the form (null: see AddOnce), with a guest's plus-one before the guest and the other half of the couple after. */
export async function saveRecord(
  subject: Subject,
  form: FormState,
  rules: FormRules,
  addOnce: AddOnce,
): Promise<ApiRecord | null> {
  const { config, record } = subject;
  const payload = payloadOf(subject, form, rules);
  if (!record) return addOnce(config.endpoint, payload);

  const { guest, partner } = guestFacts(subject, form);
  if (guest && !partner) {
    const first = beforePairing(subject, form, payload);
    if (first) await patch(`${config.endpoint}/${record.id}`, first);
    // Paired, the gift is the two of them's together: this form's amount would overwrite it.
    if (await pair(guest.id, form)) delete payload.gift_amount;
  }
  const saved = await patch(`${config.endpoint}/${record.id}`, payload);
  if (guest && partner && isCouple(guest.guest_type))
    await patch(`/api/v1/guests/${partner.id}`, personPayload(form.coupleValues));
  return saved;
}
