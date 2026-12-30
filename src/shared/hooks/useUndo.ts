"use client";

import { useCallback } from "react";

import { undoChange } from "@/shared/client/undo";
import { t } from "@/shared/i18n";

import { useToast } from "@/shared/ui/Toast";
import { useToastAction } from "./useAction";

/** Says that something was changed, with an Undo that puts it back; without one, only says it. */
export function useUndoToast(): (message: string, undo: (() => Promise<unknown>) | null) => void {
  const showToast = useToast();
  const { run } = useToastAction();
  return useCallback(
    (message, undo) => {
      const onClick = async () => {
        if (undo && (await run(undo, t("Could not undo this change.")))) showToast(t("Change undone."));
      };
      showToast(message, false, undo ? { label: t("Undo"), onClick, isUndo: true } : undefined);
    },
    [run, showToast],
  );
}

/** The same for a change in the history, by its entry there (null when it isn't known). `after` shows what is back. */
export function useUndoChange(after: () => unknown): (message: string, changeId: number | null) => void {
  const sayUndo = useUndoToast();
  return useCallback(
    (message, changeId) => {
      const undo = async (id: number) => {
        try {
          await undoChange(id);
        } finally {
          // Refused means that someone changed it meanwhile: that has to show too.
          await after();
        }
      };
      sayUndo(message, changeId === null ? null : () => undo(changeId));
    },
    [sayUndo, after],
  );
}
