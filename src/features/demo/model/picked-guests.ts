/** Several of the demo's guests changed or deleted at once (src/features/guests/server/picked-guests.ts). */
import { pickedSummary } from "@/features/guests/model/picked-summary";
import type { PickedChange } from "@/shared/domain/schemas/picked-guests";

import type { DemoGuest } from "./blank-rows";
import { deleteGuest } from "./guests";
import { pair, partnerOf, settle } from "./pairs";
import { withSeats } from "./seats";
import { change as record, find, get, type DemoStore, type Ref, type Values } from "./store";

const pickedIn = (store: DemoStore, body: Values): DemoGuest[] =>
  (body.guest_ids as number[]).map((id) => get(store, "guests", id));

export function changePicked(store: DemoStore, body: Values): { changed: number; change_id: number | null } {
  const change = body.change as PickedChange;
  const refs = new Map<number, Ref>(
    pickedIn(store, body)
      .flatMap((guest) => pair(store, guest))
      .map((ref) => [ref[1], ref]),
  );
  const table = "table_id" in change ? find(store, "tables", change.table_id) : undefined;
  const change_id = record(store, {
    action: "update",
    summary: pickedSummary(change, refs.size, table?.table_number ?? null),
    refs: [...refs.values()],
    work: () =>
      withSeats(store, () => {
        for (const id of refs.keys()) Object.assign(get(store, "guests", id), change);
        for (const id of refs.keys()) settle(store, get(store, "guests", id));
      }),
  });
  return { changed: refs.size, change_id };
}

export function deletePicked(store: DemoStore, body: Values): { ok: true } {
  const picked = pickedIn(store, body);
  for (const { id } of picked) {
    const guest = find(store, "guests", id);
    if (!guest) continue;
    const keepsPlusOne = !picked.some((one) => one.id === partnerOf(store, guest)?.id);
    deleteGuest(store, id, new URLSearchParams(keepsPlusOne ? "keep_plus_one=true" : ""));
  }
  return { ok: true };
}
