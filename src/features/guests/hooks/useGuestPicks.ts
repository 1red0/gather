"use client";

import { useState } from "react";

import { api, type ApiRecord } from "@/shared/client/api";
import type { Guest } from "@/shared/domain/records";
import { useToastAction } from "@/shared/hooks/useAction";
import { useUndoChange } from "@/shared/hooks/useUndo";
import { t, tn } from "@/shared/i18n";
import { useToast } from "@/shared/ui/Toast";

import { isSpecialGuest } from "../model/pairs";
import type { ChangeOption } from "../model/picked-choices";

const NOBODY: ReadonlySet<number> = new Set();

/**
 * Several guests picked in the list, to change or delete at once. The couple and godparents are changed one by one.
 * `keep` holds the rows that change in their place.
 */
export function useGuestPicks(guests: Guest[], reload: () => void, keep: (ids: number[]) => void) {
  const showToast = useToast();
  const { busy, run } = useToastAction();
  const sayUndo = useUndoChange(reload);
  const [on, setOn] = useState(false);
  const [ids, setIds] = useState(NOBODY);
  // Whoever was deleted meanwhile, elsewhere too, is no longer picked.
  const picked = guests.filter(({ id }) => ids.has(id));
  const guest_ids = picked.map(({ id }) => id);

  const stop = () => {
    setOn(false);
    setIds(NOBODY);
  };
  return {
    on,
    start: () => setOn(true),
    stop,
    busy,
    count: picked.length,
    has: (id: number) => ids.has(id),
    canPick: ({ guest_type }: ApiRecord) => !isSpecialGuest(guest_type),
    toggle: (id: number) => setIds(new Set(ids.has(id) ? [...ids].filter((one) => one !== id) : [...ids, id])),
    /** Adds these to the picked ones. */
    pickAll: (shown: ApiRecord[]) => {
      const free = shown.filter(({ guest_type }) => !isSpecialGuest(guest_type)).map(({ id }) => id);
      setIds(new Set([...ids, ...free]));
    },
    pickNone: () => setIds(NOBODY),
    change: ({ change, said }: ChangeOption) =>
      run(async () => {
        const { changed, change_id } = await api<{ changed: number; change_id: number | null }>(
          "/api/v1/guests/picked",
          { method: "PATCH", body: { guest_ids, change } },
        );
        keep(guest_ids);
        reload();
        sayUndo(tn(changed, "Changed: {what} ({n} guest)", "Changed: {what} ({n} guests)", { what: said }), change_id);
      }, t("Could not save these details.")),
    erase: async () => {
      await api("/api/v1/guests/picked", { method: "DELETE", body: { guest_ids } });
      stop();
      reload();
      showToast(tn(guest_ids.length, "Deleted {n} guest", "Deleted {n} guests"));
    },
  };
}

export type GuestPicks = ReturnType<typeof useGuestPicks>;
