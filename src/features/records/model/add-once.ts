import { api, type ApiRecord } from "@/shared/client/api";
import { refusalValue } from "@/shared/client/error-text";
import { HttpError } from "@/shared/errors";

/** Adds a record; null when it was added by an earlier try, before what is sent now was changed. */
export type AddOnce = (path: string, body: unknown) => Promise<ApiRecord | null>;

/** The server said no (and saved nothing), instead of no answer coming at all. */
const isRefusal = (failure: unknown) => failure instanceof HttpError && failure.status < 500;

/**
 * For one open form. On a bad connection a save can arrive while its answer
 * gets lost: the next try then finds what the first one added, instead of
 * adding it again.
 */
export function onceAdder(): AddOnce {
  const saveId = crypto.randomUUID();
  /** What was sent without an answer: one of these may have been saved. */
  const unanswered: string[] = [];

  return async (path, body) => {
    const sent = JSON.stringify(body);
    try {
      return await api<ApiRecord>(path, { method: "POST", body, saveId });
    } catch (failure) {
      const id = refusalValue(failure, "savedBefore", "id");
      if (id === undefined) {
        if (!isRefusal(failure)) unanswered.push(sent);
        throw failure;
      }
      return unanswered.every((other) => other === sent) ? api<ApiRecord>(`${path}/${id}`) : null;
    }
  };
}
