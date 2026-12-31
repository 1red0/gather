"use client";

import { useRef, useState } from "react";

import { isNoConnection } from "@/shared/client/connection";
import { undoChange } from "@/shared/client/undo";
import { useToastAction } from "@/shared/hooks/useAction";
import { t } from "@/shared/i18n";
import { useToast } from "@/shared/ui/Toast";

import { NO_STEPS, turnedRound, withStep, type Step, type Steps } from "../model/undo-steps";

/** Lets the answer of a save that just came be written down first. */
const soon = () => new Promise((resolve) => setTimeout(resolve));

/**
 * The changes made on the seating page since it was opened, to take back one by
 * one and do again. Each is an entry of the history, which has the rest.
 */
export function useUndoSteps(reload: () => void) {
  const showToast = useToast();
  const { run } = useToastAction();
  const [steps, setSteps] = useState(NO_STEPS);
  // The same, for what runs before React draws again.
  const now = useRef(NO_STEPS);
  const last = useRef(Promise.resolve());
  const change = (next: Steps) => {
    now.current = next;
    setSteps(next);
  };

  async function turnRound(step: Step | undefined, said: (message: string) => string) {
    if (!step) return;
    try {
      const { redo_id } = await undoChange(step.id);
      change(turnedRound(now.current, step, redo_id));
      showToast(said(step.message));
    } catch (failure) {
      // Refused: someone changed it since. The steps before it can still be taken back.
      if (!isNoConnection(failure)) change(turnedRound(now.current, step, null));
      throw failure;
    } finally {
      reload();
    }
  }

  /** One after another, however fast the keys are pressed. */
  const inTurn = (work: () => Promise<void>): Promise<void> => {
    last.current = last.current.then(soon).then(async () => {
      await run(work, t("Could not undo this change."));
    });
    return last.current;
  };
  const undone = (message: string) => t("Undone: {change}", { change: message });
  const undo = (id?: number) =>
    inTurn(() => {
      const { done } = now.current;
      return turnRound(id === undefined ? done.at(-1) : done.find((step) => step.id === id), undone);
    });

  return {
    /** Writes a change down and says it, with Undo; `isQuiet` when something else has just been said. */
    say: (message: string, id: number | null, isQuiet = false) => {
      if (id !== null) change(withStep(now.current, { id, message }));
      if (isQuiet) return;
      showToast(message, false, id === null ? undefined : { label: t("Undo"), onClick: () => undo(id), isUndo: true });
    },
    undo: () => void undo(),
    redo: () =>
      void inTurn(() =>
        turnRound(now.current.undone.at(-1), (message) => t("Done again: {change}", { change: message })),
      ),
    /** What the buttons would take back and do again. */
    next: { undo: steps.done.at(-1), redo: steps.undone.at(-1) },
  };
}

export type UndoSteps = ReturnType<typeof useUndoSteps>;
