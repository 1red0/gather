import { api } from "./api";

interface HistoryEntry {
  id: number;
  action: string;
  entity_id: number | null;
  undone_at: number | null;
}

/**
 * Finds the history entry that a delete just recorded, so the message that
 * confirms the delete can offer Undo. Returns null when it is not among the
 * latest few changes (someone else changed something in between).
 */
export async function findDeleteEntry(entityId: number): Promise<number | null> {
  const entries = await api<HistoryEntry[]>("/api/v1/history?offset=0&limit=10");
  return entries.find((entry) => entry.action === "delete" && entry.entity_id === entityId && entry.undone_at == null)?.id ?? null;
}

/** Restores what a history entry changed (the same as Undo on the History page). */
export function undoChange(entryId: number): Promise<unknown> {
  return api(`/api/v1/history/${entryId}/undo`, { method: "POST" });
}
