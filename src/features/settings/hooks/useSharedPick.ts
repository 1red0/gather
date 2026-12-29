"use client";

import { useToastAction } from "@/shared/hooks/useAction";
import { useUndoChange } from "@/shared/hooks/useUndo";

/** Saves a choice that shows at once for the whole wedding, and offers Undo. */
export function useSharedPick<T>({
  shown,
  save,
  reload,
  changed,
}: {
  shown: () => T;
  /** Answers with the change's place in the history; null when nothing changed. */
  save: (choice: T) => Promise<number | null>;
  reload: () => Promise<void>;
  /** What the toast says. */
  changed: string;
}) {
  const { run } = useToastAction();
  const sayUndo = useUndoChange(reload);

  return (choice: T) =>
    run(async () => {
      if (choice === shown()) return;
      const changeId = await save(choice);
      if (changeId !== null) sayUndo(changed, changeId);
    });
}
