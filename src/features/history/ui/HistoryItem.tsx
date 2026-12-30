import { formatDateTime, humanize } from "@/shared/client/format";
import { t, tn } from "@/shared/i18n";
import { BadgeIcon } from "@/shared/ui/Icons";

import type { Names } from "../model/field-text";
import { changeLines, deletesFile, type Entry, isErased, isUndo } from "../model/changes";
import { translateSummary } from "../model/history-text";

/** Changes made by no member in particular; everyone else is a username. */
const ACTOR_LABELS = new Set(["RSVP link", "Master account"]);

const KINDS = new Map([
  ["create", { icon: "plus", label: "Added" }],
  ["update", { icon: "edit", label: "Edited" }],
  ["delete", { icon: "trash", label: "Deleted" }],
  ["undo", { icon: "undo", label: "Reverted" }],
]);

/** What kind of change it was, with its icon. */
function ActionBadge({ entry }: { entry: Entry }) {
  const kind = KINDS.get(entry.action);
  const isRedo = entry.action === "undo" && !isUndo(entry);
  return (
    <span className={`history-action action-${entry.action}`}>
      <BadgeIcon name={isRedo ? "redo" : (kind?.icon ?? "history")} />
      {isRedo ? t("Redone") : t(kind?.label ?? humanize(entry.action))}
    </span>
  );
}

/** Each field that was edited; what was added or deleted has none worth listing. */
function Details({ entry, names }: { entry: Entry; names: Names | null }) {
  const lines = !names || entry.action === "create" || entry.action === "delete" ? [] : changeLines(entry, names);
  if (lines.length === 0) return null;
  return (
    <details className="history-details">
      <summary>{tn(lines.length, "{n} change", "{n} changes")}</summary>
      <ul>
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </details>
  );
}

function undoLabel(entry: Entry, busy: boolean): string {
  if (busy) return t("Reverting...");
  return isUndo(entry) ? t("Redo") : t("Revert");
}

/** One change: what, who, when, and taking it back. */
export function HistoryItem({
  entry,
  names,
  busy,
  isFirst,
  onUndo,
}: {
  entry: Entry;
  /** What the ids in it stand for; null until known, and until then it has no details. */
  names: Names | null;
  /** The entry being taken back now, by id. */
  busy: number | null;
  /** It has to be taken back before the one that was just refused. */
  isFirst: boolean;
  /** Left out when it can't be taken back. */
  onUndo: (() => void) | undefined;
}) {
  return (
    <li
      id={`change-${entry.id}`}
      className={["history-item", entry.undone_at && "is-undone", isFirst && "is-first"].filter(Boolean).join(" ")}
    >
      <ActionBadge entry={entry} />
      <div className="history-body">
        <p className="history-summary">{translateSummary(entry.summary)}</p>
        <p className="history-meta">
          {formatDateTime(entry.at)} · {ACTOR_LABELS.has(entry.actor) ? t(entry.actor) : entry.actor}
          {entry.undone_at ? ` · ${t("reverted")}` : ""}
        </p>
        {isFirst && <p className="history-first">{t("Revert this one first.")}</p>}
        <Details entry={entry} names={names} />
      </div>
      {(isErased(entry) || deletesFile(entry)) && <span className="history-final">{t("Irreversible")}</span>}
      {onUndo && (
        <button
          className="button button-secondary history-undo"
          type="button"
          disabled={busy !== null}
          onClick={onUndo}
        >
          {undoLabel(entry, busy === entry.id)}
        </button>
      )}
    </li>
  );
}
