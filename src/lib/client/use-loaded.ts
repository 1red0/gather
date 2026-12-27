"use client";

import { useEffect, useState, type Dispatch, type SetStateAction } from "react";

import { useToast } from "@/components/Toast";
import { t, tServer } from "@/lib/i18n";

import { api } from "./api";

/** What the API answers at `path`, null until it does; a toast says why it couldn't. Loads nothing without a path, and again when `again` changes. */
export function useLoaded<T>(path: string | null, again?: unknown): [T | null, Dispatch<SetStateAction<T | null>>] {
  const showToast = useToast();
  const [loaded, setLoaded] = useState<T | null>(null);

  useEffect(() => {
    if (!path) return;
    let cancelled = false;
    api<T>(path)
      .then((answer) => !cancelled && setLoaded(answer))
      .catch((error) => !cancelled && showToast(tServer((error as Error).message), true));
    return () => {
      cancelled = true;
    };
  }, [path, again, showToast]);

  return [loaded, setLoaded];
}

/** Says that a change was saved, with an Undo that puts it back. */
export function useUndoToast(): (message: string, undo: () => Promise<void>) => void {
  const showToast = useToast();
  return (message, undo) => {
    const onClick = async () => {
      try {
        await undo();
        showToast(t("Change undone."));
      } catch (error) {
        showToast(tServer((error as Error).message), true);
      }
    };
    showToast(message, false, { label: t("Undo"), onClick });
  };
}
