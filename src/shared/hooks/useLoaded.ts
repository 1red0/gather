"use client";

import { useCallback, useEffect, useState, type Dispatch, type SetStateAction } from "react";

import { api } from "@/shared/client/api";
import { isNoConnection } from "@/shared/client/connection";
import { errorText } from "@/shared/client/error-text";
import { t } from "@/shared/i18n";

import { useToast } from "@/shared/ui/Toast";

import { useOnceBack } from "./useOnceBack";
import { useOnReturn } from "./useOnReturn";

export interface Loaded<T> {
  /** Null until it is here. What was loaded stays while it loads again. */
  data: T | null;
  /** Shows a change at once, without loading everything again. */
  setData: Dispatch<SetStateAction<T | null>>;
  /** Why the last try failed. */
  error: string | null;
  reload: () => void;
  /** How often it was loaded again, for what has to follow. */
  loads: number;
}

const ask = <T>(source: string | (() => Promise<T>)) => (typeof source === "string" ? api<T>(source) : source());

/**
 * The one way a screen gets its data: from an address of the API, or from a
 * function that puts several answers together. Such a function must stay the
 * same between renders (outside the component, or in `useCallback`), since a
 * new one loads again. Null loads nothing. `otherwise` is said when the
 * server gave no reason. Without internet it loads by itself once that is back.
 */
export function useLoaded<T>(source: string | (() => Promise<T>) | null, otherwise?: string): Loaded<T> {
  const [data, setData] = useState<T | null>(null);
  const [failure, setFailure] = useState<unknown>(null);
  const [loads, setLoads] = useState(0);
  const reload = useCallback(() => setLoads((count) => count + 1), []);

  useEffect(() => {
    if (source === null) return;
    let left = false;
    const show = (answer: T) => {
      if (left) return;
      setData(answer);
      setFailure(null);
    };
    ask(source).then(show, (reason: unknown) => !left && setFailure(reason));
    return () => {
      left = true;
    };
  }, [source, loads]);

  useOnceBack(isNoConnection(failure), reload);
  const error =
    failure === null ? null : errorText(failure, otherwise, t("It loads by itself when the connection is back."));

  return { data, setData, error, reload, loads };
}

/** `useLoaded` for what others may change meanwhile: it loads again whenever the person comes back to the page. */
export function useFreshLoaded<T>(...asked: Parameters<typeof useLoaded<T>>): Loaded<T> {
  const loaded = useLoaded<T>(...asked);
  useOnReturn(loaded.reload);
  return loaded;
}

/** Says an error in a toast, for what the page also works without. */
export function useErrorToast(error: string | null): void {
  const showToast = useToast();
  useEffect(() => {
    if (error) showToast(error, true);
  }, [error, showToast]);
}
