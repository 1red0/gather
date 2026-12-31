import { api } from "./api";

interface HistoryEntry {
  id: number;
  action: string;
  entity_id: number | null;
  undone_at: number | null;
}

/**
 * Finds the history entry that a change just recorded, so the message that
 * confirms it can offer Undo. Null when it is not among the latest few changes
 * (someone else changed something in between), or can't be looked up: the
 * change itself went through, so that is no reason to report a failure.
 */
export async function findChangeEntry(action: "update" | "delete", entityId: number): Promise<number | null> {
  const entries = await api<HistoryEntry[]>("/api/v1/history?offset=0&limit=10").catch(() => []);
  return (
    entries.find((entry) => entry.action === action && entry.entity_id === entityId && entry.undone_at == null)?.id ??
    null
  );
}

export const findDeleteEntry = (entityId: number) => findChangeEntry("delete", entityId);

/** Restores what a history entry changed (the same as Undo on the History page). Undoing `redo_id` brings it back. */
export function undoChange(entryId: number): Promise<{ redo_id: number | null }> {
  return api(`/api/v1/history/${entryId}/undo`, { method: "POST" });
}
