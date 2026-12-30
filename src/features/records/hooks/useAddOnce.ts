"use client";

import { useRef } from "react";

import { api, type ApiRecord } from "@/shared/client/api";
import { refusalValue } from "@/shared/client/error-text";
import { HttpError } from "@/shared/errors";

/** Adds a record; null when it was added by an earlier try, before what is sent now was changed. */
export type AddOnce = (path: string, body: unknown) => Promise<ApiRecord | null>;

/** The server said no (and saved nothing), instead of no answer coming at all. */
const isRefusal = (failure: unknown) => failure instanceof HttpError && failure.status < 500;

/**
 * Adds what an open form holds once, however many times it is sent. On a bad
 * connection a save can arrive while its answer gets lost: the next try then
 * finds what the first one added, instead of adding it again.
 */
export function useAddOnce(): AddOnce {
  const saveId = useRef<string>(undefined);
  /** What was sent without an answer: one of these may have been saved. */
  const unanswered = useRef<string[]>([]);

  return async (path, body) => {
    saveId.current ??= crypto.randomUUID();
    const sent = JSON.stringify(body);
    try {
      return await api<ApiRecord>(path, { method: "POST", body, saveId: saveId.current });
    } catch (failure) {
      const id = refusalValue(failure, "savedBefore", "id");
      if (id === undefined) {
        if (!isRefusal(failure)) unanswered.current.push(sent);
        throw failure;
      }
      return unanswered.current.every((other) => other === sent) ? api<ApiRecord>(`${path}/${id}`) : null;
    }
  };
}
