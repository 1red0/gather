import { currentActor } from "../actor";
import { SUMMARY_LENGTH } from "../db/forget-guests";
import { type AuditedTable, type Executor, refKey, type RowRef, sameRow, snapshot, type Snapshot } from "./snapshots";

export interface ChangeInput {
  action: "create" | "update" | "delete" | "undo";
  entity: string;
  entityId: number | null;
  summary: string;
  before: Snapshot[];
  after: Snapshot[];
}

/** Stores a history entry, unless nothing actually changed; returns its id (null when nothing changed). */
export async function recordChange(db: Executor, change: ChangeInput): Promise<number | null> {
  const before = new Map(change.before.map((snap) => [refKey(snap), snap]));
  const after = new Map(change.after.map((snap) => [refKey(snap), snap]));
  const keys = new Set([...before.keys(), ...after.keys()]);
  const changed = [...keys].filter((key) => !sameRow(before.get(key)?.row ?? null, after.get(key)?.row ?? null));
  if (changed.length === 0) return null;

  const pick = (map: Map<string, Snapshot>) =>
    changed.map((key) => {
      const [table, id] = key.split(":");
      return map.get(key) ?? { table: table as AuditedTable, id: Number(id), row: null };
    });
  const actor = currentActor();
  const row = await db
    .insertInto("audit_log")
    .values({
      at: Date.now(),
      user_id: actor.userId,
      actor: actor.name,
      action: change.action,
      entity: change.entity,
      entity_id: change.entityId,
      summary: change.summary.slice(0, SUMMARY_LENGTH),
      before_rows: JSON.stringify(pick(before)),
      after_rows: JSON.stringify(pick(after)),
      save_id: change.action === "create" ? (actor.saveId ?? null) : null,
    })
    .returning("id")
    .executeTakeFirstOrThrow();
  return row.id;
}

/**
 * Snapshots `refs`, runs `work`, snapshots again (plus any rows `work`
 * reports as created) and records the difference as one history entry.
 */
export async function audited<T>(
  db: Executor,
  meta: {
    action: ChangeInput["action"];
    entity: string;
    refs: Array<RowRef | null | undefined>;
    /** Receives the id of the history entry (null when nothing changed), e.g. for an Undo button. */
    onRecorded?: (entryId: number | null) => void;
  },
  work: () => Promise<{ result: T; summary: string; entityId?: number | null; created?: RowRef[]; touched?: RowRef[] }>,
): Promise<T> {
  const before = await snapshot(db, meta.refs);
  const outcome = await work();
  const after = await snapshot(db, [...meta.refs, ...(outcome.created ?? []), ...(outcome.touched ?? [])]);
  const entryId = await recordChange(db, {
    action: meta.action,
    entity: meta.entity,
    entityId: outcome.entityId ?? meta.refs.find(Boolean)?.id ?? outcome.created?.[0]?.id ?? null,
    summary: outcome.summary,
    before,
    after,
  });
  meta.onRecorded?.(entryId);
  return outcome.result;
}
