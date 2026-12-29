"use client";

import { useCallback, useEffect, useState } from "react";

import { api } from "@/lib/client/api";
import { currencyOf, formatIn } from "@/lib/client/item-money";
import { formatDateTime, humanize } from "@/lib/client/format";
import { translateSummary } from "@/lib/client/history-text";
import { loadAppearance } from "@/lib/client/wedding-appearance";
import { t, tn, tServer } from "@/lib/i18n";

import { BadgeIcon } from "./Icons";
import { EmptyArt } from "./Look";
import { useCanEdit } from "./PlannerContext";
import { ConfirmDialog } from "./SmallDialog";
import { useToast } from "./Toast";
import { Loading } from "./Loading";
import { PageTitle } from "./PageTitle";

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
/** A file is added or removed by marking its row; the rest of the row never changes. */
const fileLine = (file: Record<string, unknown>) =>
  `${file.file_name}: ${file.removed_at == null ? t("added") : t("removed")}`;

const HIDDEN_FIELDS = new Set(["id", "partner_id", "rsvp_responded_at", "item_table", "item_id"]);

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
    if (after.table === "attachments") {
      const file = after.row;
      if (file && file.removed_at !== before?.removed_at) lines.push(fileLine(file));
      continue;
    }
    const payment = after.table === "payments" ? (after.row ?? before) : null;
    const name = payment
      ? t("Payment of {amount}", { amount: formatIn(Number(payment.amount), currencyOf(payment)) })
      : String(after.row?.name ?? before?.name ?? after.row?.title ?? before?.title ?? `#${after.id}`);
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

/** Who deleted guests, and when: the guests themselves are erased. */
const isErased = (entry: Entry) => entry.after.length === 0;
/** Taking this back deletes a guest it added, and with them everything the history says about them. */
const erasesGuest = (entry: Entry) =>
  entry.after.some(
    (after) =>
      after.table === "guests" &&
      after.row &&
      !entry.before.find((before) => before.table === "guests" && before.id === after.id)?.row,
  );

/** Files deleted permanently, by id. */
const goneFiles = (entries: Entry[]) =>
  new Set(
    entries
      .flatMap((entry) => entry.after)
      .filter((snap) => snap.table === "attachments" && !snap.row)
      .map((snap) => snap.id),
  );
/** Only about files that are gone for good: there is nothing left to undo. */
const isFinal = (entry: Entry, gone: Set<number>) =>
  entry.after.length > 0 && entry.after.every((snap) => snap.table === "attachments" && gone.has(snap.id));

/** Changes made by no member in particular; everyone else is a username. */
const ACTOR_LABELS = new Set(["RSVP link", "Master account"]);

const ACTION_ICON: Record<string, string> = { create: "plus", update: "edit", delete: "trash", undo: "undo" };
const ACTION_LABEL: Record<string, string> = { create: "Added", update: "Edited", delete: "Deleted", undo: "Reverted" };

export function History() {
  const showToast = useToast();
  const canEdit = useCanEdit();
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [limit, setLimit] = useState(PAGE);
  const [busy, setBusy] = useState<number | null>(null);
  const [asking, setAsking] = useState<Entry | null>(null);
  const [reloadCount, setReloadCount] = useState(0);
  const reload = useCallback(() => setReloadCount((count) => count + 1), []);

  useEffect(() => {
    let cancelled = false;
    api<Entry[]>(`/api/v1/history?offset=0&limit=${limit}`)
      .then((loaded) => !cancelled && setEntries(loaded))
      .catch(
        (error) => !cancelled && showToast(tServer((error as Error).message) || t("Could not load the history."), true),
      );
    return () => {
      cancelled = true;
    };
  }, [limit, reloadCount, showToast]);

  /** An undo entry that took a change back: undoing it brings the change back again. */
  const isUndo = (entry: Entry) => entry.action === "undo" && !entry.summary.startsWith("Redid: ");

  async function undo(entry: Entry) {
    // No confirmation box: an undo is itself a change that can be undone here. Only erasing a guest asks first.
    setBusy(entry.id);
    try {
      await api(`/api/v1/history/${entry.id}/undo`, { method: "POST" });
      showToast(isUndo(entry) ? t("Change redone.") : t("Change reverted."));
      reload();
      // Undoing a change of the wedding's colours shows at once.
      if (entry.entity === "event_details") await loadAppearance().catch(() => {});
    } catch (error) {
      showToast(tServer((error as Error).message) || t("Could not revert this change."), true);
    } finally {
      setBusy(null);
    }
  }

  const gone = goneFiles(entries ?? []);

  return (
    <section className="page-content" aria-labelledby="history-title">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{t("EVERY CHANGE")}</p>
          <PageTitle id="history-title">{t("History")}</PageTitle>
          <p className="page-description">
            {t(
              "Every change, who made it, and a way back. Revert works while the records are unchanged since. Deleted guests are erased from here too.",
            )}
          </p>
        </div>
      </div>

      {entries === null ? (
        <Loading />
      ) : entries.length === 0 ? (
        <div className="empty-state list-frame">
          <EmptyArt />
          <h2>{t("No changes yet")}</h2>
          <p>{t("Edits you make from now on will show up here.")}</p>
        </div>
      ) : (
        <ol className="history-list">
          {entries.map((entry) => {
            const details = changes(entry);
            return (
              <li key={entry.id} className={`history-item${entry.undone_at ? " is-undone" : ""}`}>
                <span className={`history-action action-${entry.action}`}>
                  <BadgeIcon
                    name={entry.action === "undo" && !isUndo(entry) ? "redo" : (ACTION_ICON[entry.action] ?? "history")}
                  />
                  {entry.action === "undo" && !isUndo(entry)
                    ? t("Redone")
                    : ACTION_LABEL[entry.action]
                      ? t(ACTION_LABEL[entry.action])
                      : humanize(entry.action)}
                </span>
                <div className="history-body">
                  <p className="history-summary">{translateSummary(entry.summary)}</p>
                  <p className="history-meta">
                    {formatDateTime(entry.at)} · {ACTOR_LABELS.has(entry.actor) ? t(entry.actor) : entry.actor}
                    {entry.undone_at ? ` · ${t("reverted")}` : ""}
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
                {(isErased(entry) || entry.after.some((snap) => snap.table === "attachments" && !snap.row)) && (
                  <span className="history-final">{t("Irreversible")}</span>
                )}
                {canEdit && !entry.undone_at && !isErased(entry) && !isFinal(entry, gone) && (
                  <button
                    className="button button-secondary history-undo"
                    type="button"
                    disabled={busy !== null}
                    onClick={() => (erasesGuest(entry) ? setAsking(entry) : undo(entry))}
                  >
                    {busy === entry.id ? t("Reverting...") : isUndo(entry) ? t("Redo") : t("Revert")}
                  </button>
                )}
              </li>
            );
          })}
        </ol>
      )}
      {entries && entries.length === limit && (
        <button
          className="button button-quiet load-more"
          type="button"
          onClick={() => setLimit((current) => current + PAGE)}
        >
          {t("Show older changes")}
        </button>
      )}
      {asking && (
        <ConfirmDialog
          title={t("Delete the guest this added?")}
          text={t("Everything about them is erased, from the history too. This can't be undone.")}
          action={t("Delete permanently")}
          danger
          onConfirm={async () => {
            await undo(asking);
            setAsking(null);
          }}
          onClose={() => setAsking(null)}
        />
      )}
    </section>
  );
}
