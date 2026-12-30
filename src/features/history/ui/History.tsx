"use client";

import { useState } from "react";

import { t } from "@/shared/i18n";

import { EmptyArt } from "@/shared/appearance/Look";
import { useCanEdit } from "@/shared/ui/PlannerContext";
import { ConfirmDialog } from "@/shared/ui/SmallDialog";
import { Loading } from "@/shared/ui/Loading";
import { PageTitle } from "@/shared/ui/PageTitle";

import { useHistory } from "../hooks/useHistory";
import { addedGuests, canBeUndone, type Entry, goneFiles } from "../model/changes";
import { HistoryItem } from "./HistoryItem";

function NoChanges() {
  return (
    <div className="empty-state list-frame">
      <EmptyArt />
      <h2>{t("No changes yet")}</h2>
      <p>{t("Edits you make from now on will show up here.")}</p>
    </div>
  );
}

/** Taking back that a guest was added erases them for good, so it asks first, by name. */
function EraseAdded({
  names,
  onConfirm,
  onClose,
}: {
  names: string[];
  onConfirm: () => Promise<void>;
  onClose: () => void;
}) {
  const [name = "", partner] = names;
  return (
    <ConfirmDialog
      title={t("Delete {name}?", { name })}
      text={
        partner
          ? t(
              "{name} is deleted with them. Everything about both is erased, from the history too. This can't be undone.",
              { name: partner },
            )
          : t("Everything about them is erased, from the history too. This can't be undone.")
      }
      action={t("Delete permanently")}
      danger
      onConfirm={onConfirm}
      onClose={onClose}
    />
  );
}

export function History() {
  const canEdit = useCanEdit();
  const { entries, error, reload, names, busy, first, undo, hasMore, showMore } = useHistory();
  const [asking, setAsking] = useState<Entry | null>(null);
  // No confirmation box: an undo is itself a change that can be undone here. Only erasing a guest asks first.
  const askOrUndo = (entry: Entry) => (addedGuests(entry).length > 0 ? setAsking(entry) : void undo(entry));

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

      {entries === null && <Loading error={error} onRetry={reload} />}
      {entries?.length === 0 && <NoChanges />}
      {entries !== null && entries.length > 0 && (
        <ol className="history-list">
          {entries.map((entry) => (
            <HistoryItem
              key={entry.id}
              entry={entry}
              names={names}
              busy={busy}
              isFirst={entry.id === first}
              onUndo={canEdit && canBeUndone(entry, gone) ? () => askOrUndo(entry) : undefined}
            />
          ))}
        </ol>
      )}
      {hasMore && (
        <button className="button button-quiet load-more" type="button" onClick={showMore}>
          {t("Show older changes")}
        </button>
      )}
      {asking && (
        <EraseAdded
          names={addedGuests(asking)}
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
