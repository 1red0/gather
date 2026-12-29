"use client";

import { useEffect, useRef, useState } from "react";

import { api } from "@/shared/client/api";
import { undoChange } from "@/shared/client/undo";
import type { Attachment } from "@/shared/domain/attachments";

interface Removed {
  file: Attachment;
  /** The change that brings it back; null when it can't come back. */
  changeId: number | null;
  permanently?: boolean;
}

/** The files taken off while the form is open, still listed so that they can be put back. */
export function useRemovals(onChanged: () => void) {
  const [removed, setRemoved] = useState<Removed[]>([]);
  // Requests go on when the dialog closes; their result then only refreshes the list.
  const open = useRef(true);
  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
    };
  }, []);

  function note(entry: Removed) {
    if (open.current) setRemoved((current) => [...current.filter(({ file }) => file.id !== entry.file.id), entry]);
    onChanged();
  }

  async function remove(file: Attachment): Promise<void> {
    const path = `/api/v1/attachments/${file.id}`;
    const { change_id: changeId } = await api<{ change_id: number | null }>(path, { method: "DELETE" });
    note({ file, changeId });
  }

  /** Deletes the file from the storage as well, whether it was removed before or not. */
  async function deletePermanently(file: Attachment): Promise<void> {
    await api(`/api/v1/attachments/${file.id}?permanently=true`, { method: "DELETE" });
    note({ file, changeId: null, permanently: true });
  }

  async function restore(id: number, changeId: number): Promise<void> {
    await undoChange(changeId);
    setRemoved((current) => current.filter(({ file }) => file.id !== id));
    onChanged();
  }

  const removedOf = (paymentId: number | null) => removed.filter(({ file }) => file.payment_id === paymentId);
  return { removedOf, remove, deletePermanently, restore };
}
