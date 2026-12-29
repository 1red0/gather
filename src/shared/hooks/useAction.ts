"use client";

import { useCallback, useState } from "react";

import { errorText } from "@/shared/client/error-text";

import { useToast } from "@/shared/ui/Toast";

/** Does the work and tells whether it went well; a failure is said, never thrown. */
export type RunAction = (work: () => Promise<unknown>, otherwise?: string) => Promise<boolean>;

function useRun(say: (error: string) => void): { busy: boolean; run: RunAction } {
  const [busy, setBusy] = useState(false);
  const run = useCallback<RunAction>(
    async (work, otherwise) => {
      setBusy(true);
      try {
        await work();
        return true;
      } catch (failure) {
        say(errorText(failure, otherwise));
        return false;
      } finally {
        setBusy(false);
      }
    },
    [say],
  );
  return { busy, run };
}

/** What a form or a dialog does: `busy` meanwhile, and `error` to show in it (`ErrorMessage`) when it fails. */
export function useAction() {
  const [error, setError] = useState<string | null>(null);
  const { busy, run: start } = useRun(setError);
  const run = useCallback<RunAction>(
    (work, otherwise) => {
      setError(null);
      return start(work, otherwise);
    },
    [start],
  );
  return { busy, error, setError, run };
}

/** What a button on a page does: a toast says why it failed. */
export function useToastAction() {
  const showToast = useToast();
  const say = useCallback((error: string) => showToast(error, true), [showToast]);
  return useRun(say);
}
