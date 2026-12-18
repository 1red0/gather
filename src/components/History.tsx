"use client";

import { useCallback, useEffect, useState } from "react";

import { api } from "@/lib/client/api";
import { formatDateTime, humanize } from "@/lib/client/format";
import { translateSummary } from "@/lib/client/history-text";
import { t, tn, tServer } from "@/lib/i18n";

import { useCanEdit } from "./PlannerContext";
import { useToast } from "./Toast";

interface Snapshot {
  table: string;
  id: number;
  row: Record<string, unknown> | null;
}

interface Entry {
  id: number;
  at: number;
  actor: string;
  action: string;
  entity: string;
  summary: string;
  before: Snapshot[];
  after: Snapshot[];
  undone_at: number | null;
}

const PAGE = 50;
const HIDDEN_FIELDS = new Set(["id", "partner_id", "rsvp_responded_at"]);

function show(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "string" && /^[a-z]+(_[a-z]+)*$/.test(value)) return humanize(value);
  return String(value);
}

/** The fields that changed, for each record an entry touched. */
function changes(entry: Entry): string[] {
  const lines: string[] = [];
  for (const after of entry.after) {
    const before = entry.before.find((snap) => snap.table === after.table && snap.id === after.id)?.row ?? null;
    const name = String(after.row?.name ?? before?.name ?? after.row?.title ?? before?.title ?? `#${after.id}`);
    if (!before && after.row) lines.push(`${name}: ${t("added")}`);
    else if (before && !after.row) lines.push(`${name}: ${t("removed")}`);
    else if (before && after.row) {
      for (const [field, value] of Object.entries(after.row)) {
        if (HIDDEN_FIELDS.has(field) || JSON.stringify(value) === JSON.stringify(before[field])) continue;
        lines.push(`${name}: ${humanize(field)} ${show(before[field])} → ${show(value)}`);
      }
    }
  }
  return lines;
}

const ACTION_LABEL: Record<string, string> = { create: "Added", update: "Edited", delete: "Deleted", undo: "Undo" };


export function History() {
  const showToast = useToast();
  const canEdit = useCanEdit();
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [limit, setLimit] = useState(PAGE);
  const [busy, setBusy] = useState<number | null>(null);
  const [reloadCount, setReloadCount] = useState(0);
  const reload = useCallback(() => setReloadCount((count) => count + 1), []);

  useEffect(() => {
    let cancelled = false;
    api<Entry[]>(`/api/v1/history?offset=0&limit=${limit}`)
      .then((loaded) => !cancelled && setEntries(loaded))
      .catch((error) => !cancelled && showToast(tServer((error as Error).message) || t("Could not load the history."), true));
    return () => {
      cancelled = true;
    };
  }, [limit, reloadCount, showToast]);

  async function undo(entry: Entry) {
    if (!window.confirm(t("Undo \"{summary}\"?", { summary: translateSummary(entry.summary) }))) return;
    setBusy(entry.id);
    try {
      await api(`/api/v1/history/${entry.id}/undo`, { method: "POST" });
      showToast(t("Change undone."));
      reload();
    } catch (error) {
      showToast(tServer((error as Error).message) || t("Could not undo this change."), true);
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="page-content" aria-labelledby="history-title">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{t("NOTHING IS LOST")}</p>
          <h1 id="history-title">{t("History")}</h1>
          <p className="page-description">{t("Every change, who made it, and a way back. Undo works while the records are unchanged since.")}</p>
        </div>
      </div>

      {entries === null ? (
        <div className="loading-state">{t("Gathering the details...")}</div>
      ) : entries.length === 0 ? (
        <div className="empty-state list-frame">
          <h2>{t("No changes yet")}</h2>
          <p>{t("Edits you make from now on will show up here.")}</p>
        </div>
      ) : (
        <ol className="history-list">
          {entries.map((entry) => {
            const details = changes(entry);
            return (
              <li key={entry.id} className={`history-item${entry.undone_at ? " is-undone" : ""}`}>
                <span className={`history-action action-${entry.action}`}>{ACTION_LABEL[entry.action] ? t(ACTION_LABEL[entry.action]) : humanize(entry.action)}</span>
                <div className="history-body">
                  <p className="history-summary">{translateSummary(entry.summary)}</p>
                  <p className="history-meta">
                    {formatDateTime(entry.at)} · {entry.actor === "RSVP link" ? t("RSVP link") : entry.actor}
                    {entry.undone_at ? ` · ${t("undone")}` : ""}
                  </p>
                  {details.length > 0 && entry.action !== "create" && entry.action !== "delete" && (
                    <details className="history-details">
                      <summary>{tn(details.length, "{n} change", "{n} changes")}</summary>
                      <ul>
                        {details.map((line) => (
                          <li key={line}>{line}</li>
                        ))}
                      </ul>
                    </details>
                  )}
                </div>
                {canEdit && !entry.undone_at && (
                  <button className="button button-secondary history-undo" type="button" disabled={busy !== null} onClick={() => undo(entry)}>
                    {busy === entry.id ? t("Undoing...") : t("Undo")}
                  </button>
                )}
              </li>
            );
          })}
        </ol>
      )}
      {entries && entries.length === limit && (
        <button className="button button-quiet load-more" type="button" onClick={() => setLimit((current) => current + PAGE)}>
          {t("Show older changes")}
        </button>
      )}
    </section>
  );
}
