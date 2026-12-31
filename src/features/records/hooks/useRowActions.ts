"use client";

import { useState } from "react";

import { findPartner, messageWriters } from "@/features/guests/model/pairs";
import { api } from "@/shared/client/api";
import { findChangeEntry, findDeleteEntry } from "@/shared/client/undo";
import type { Guest, Task } from "@/shared/domain/records";
import { useToastAction } from "@/shared/hooks/useAction";
import { useUndoChange } from "@/shared/hooks/useUndo";
import { t, tn } from "@/shared/i18n";

import { enumLabel } from "../model/record-text";
import type { ResourceConfig } from "../model/resource-config";
import type { ResourceList } from "./useResourceList";

interface NewRsvp {
  guest: Guest;
  status: string;
}

/** An answer changed by hand, and who left a message with the old one. */
interface AskedRsvp extends NewRsvp {
  writers: Guest[];
}

/** "Ana and Dan: Coming", as a pair answers together. */
function answerSaid(guest: Guest, partner: Guest | undefined, status: string): string {
  const who = partner ? t("{a} and {b}", { a: guest.name, b: partner.name }) : guest.name;
  return `${who}: ${enumLabel("rsvp_status", status) ?? status}`;
}

/** What can be done to a record from its row, without opening it. `keep` holds the rows that change in their place, in a list that is filtered. */
export function useRowActions(
  config: ResourceConfig,
  { records, reload, reloadAll, showChange }: ResourceList,
  keep?: (ids: number[]) => void,
) {
  const { run } = useToastAction();
  const sayUndo = useUndoChange(reloadAll);
  /** The record whose answer or tick is being saved. */
  const [savingId, setSavingId] = useState<number | null>(null);

  /** The answer waiting to know what happens to the message that came with the old one. */
  const [asking, setAsking] = useState<AskedRsvp | null>(null);

  async function saveRsvp({ guest, status }: NewRsvp, keep_message?: boolean) {
    await api(`/api/v1/guests/${guest.id}/rsvp`, { method: "PATCH", body: { status, keep_message } });
    const partner = findPartner(guest, records as Guest[]);
    keep?.(partner ? [guest.id, partner.id] : [guest.id]);
    sayUndo(answerSaid(guest, partner, status), await findChangeEntry("update", guest.id));
  }

  async function updateRsvp(guest: Guest, status: string) {
    if (savingId === guest.id) return;
    const writers = messageWriters(guest, records as Guest[]);
    if (writers.length > 0) return setAsking({ guest, status, writers });
    setSavingId(guest.id);
    await run(() => saveRsvp({ guest, status }), t("Could not update RSVP."));
    setSavingId(null);
    reload();
  }

  /** Saves the answer that was waiting; the question shows it when it fails. */
  async function answerAsked(keepMessage: boolean) {
    if (!asking) return;
    await saveRsvp(asking, keepMessage);
    setAsking(null);
    reload();
  }

  async function toggleTask({ id, title, done }: Task) {
    if (savingId === id) return;
    keep?.([id]);
    // Tick the box right away; undo the tick if saving fails.
    showChange(id, { done: !done });
    setSavingId(id);
    const saved = await run(
      () => api(`${config.endpoint}/${id}`, { method: "PATCH", body: { done: !done } }),
      t("Could not update the task."),
    );
    if (!saved) showChange(id, { done });
    setSavingId(null);
    if (!saved) return;
    reload();
    sayUndo(
      done ? t("Still to do: {title}", { title }) : t("Done: {title}", { title }),
      await findChangeEntry("update", id),
    );
  }

  async function deleteRecord(id: number) {
    // No "are you sure?" box: the delete happens at once and the message
    // offers Undo, which restores it (the same as Undo on the History page).
    await run(async () => {
      const { files = 0 } = await api<{ files?: number }>(`${config.endpoint}/${id}`, { method: "DELETE" });
      reloadAll();
      const went = files && tn(files, "Its {n} file was deleted too.", "Its {n} files were deleted too.");
      sayUndo([config.phrases.deleted, went].filter(Boolean).join(" "), await findDeleteEntry(id));
    }, t("Could not delete this item."));
  }

  return { savingId, asking, answerAsked, stopAsking: () => setAsking(null), updateRsvp, toggleTask, deleteRecord };
}

export type RowActions = ReturnType<typeof useRowActions>;
