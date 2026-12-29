"use client";

import type { Attachment } from "@/shared/domain/attachments";
import type { PaidTable } from "@/shared/domain/enums";
import { usePlanner } from "@/shared/ui/PlannerContext";

import { useRemovals } from "./useRemovals";
import { useUploads } from "./useUploads";

/**
 * The files of the expense being edited. They are uploaded and removed right
 * away, without waiting for Save; those of a new expense or payment wait for
 * it to be saved first (sendWaiting).
 */
export function useFileEditing({
  table,
  itemId,
  files,
  onChanged,
  onWaiting,
}: {
  table: PaidTable | null;
  itemId: number | null;
  files: Attachment[];
  onChanged: () => void;
  /** A file now depends on saving the form. */
  onWaiting: () => void;
}) {
  const { receipts } = usePlanner();
  const uploads = useUploads({ table, itemId, onChanged, onWaiting });
  const removals = useRemovals(onChanged);
  return {
    /** False hides everything about files: this account may not see them, or the record has no price. */
    shown: table !== null && receipts !== "none",
    canManage: receipts === "manage",
    filesOf: (paymentId: number | null) =>
      files.filter((file) => file.item_table === table && file.item_id === itemId && file.payment_id === paymentId),
    ...uploads,
    ...removals,
  };
}

export type FileEditing = ReturnType<typeof useFileEditing>;
