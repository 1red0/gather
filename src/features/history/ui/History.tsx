"use client";

import { useState } from "react";

import { loadAppearance } from "@/shared/appearance/wedding-appearance";
import { t } from "@/shared/i18n";
import { undoChange } from "@/shared/client/undo";

import { EmptyArt } from "@/shared/appearance/Look";
import { useCanEdit } from "@/shared/ui/PlannerContext";
import { ConfirmDialog } from "@/shared/ui/SmallDialog";
import { useToast } from "@/shared/ui/Toast";
import { Loading } from "@/shared/ui/Loading";
import { PageTitle } from "@/shared/ui/PageTitle";
import { useToastAction } from "@/shared/hooks/useAction";
import { useLoaded } from "@/shared/hooks/useLoaded";
import { doNothing } from "@/shared/nothing";

import { canBeUndone, type Entry, erasesGuest, goneFiles, isUndo } from "../model/changes";
import { HistoryItem } from "./HistoryItem";

const PAGE = 50;

function NoChanges() {
  return (
    <div className="empty-state list-frame">
      <EmptyArt />
      <h2>{t("No changes yet")}</h2>
      <p>{t("Edits you make from now on will show up here.")}</p>
    </div>
  );
}

export function History() {
  const showToast = useToast();
  const canEdit = useCanEdit();
  const [limit, setLimit] = useState(PAGE);
  const {
    data: entries,
    error,
    reload,
  } = useLoaded<Entry[]>(`/api/v1/history?offset=0&limit=${limit}`, t("Could not load the history."));
  const { run } = useToastAction();
  const [busy, setBusy] = useState<number | null>(null);
  const [asking, setAsking] = useState<Entry | null>(null);

  async function undo(entry: Entry) {
    // No confirmation box: an undo is itself a change that can be undone here. Only erasing a guest asks first.
    setBusy(entry.id);
    await run(async () => {
      await undoChange(entry.id);
      showToast(isUndo(entry) ? t("Change redone.") : t("Change reverted."));
      reload();
      // Undoing a change of the wedding's colours shows at once.
      if (entry.entity === "event_details") await loadAppearance().catch(doNothing);
    }, t("Could not revert this change."));
    setBusy(null);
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

      {entries === null && <Loading error={error} onRetry={reload} />}
      {entries?.length === 0 && <NoChanges />}
      {entries !== null && entries.length > 0 && (
        <ol className="history-list">
          {entries.map((entry) => (
            <HistoryItem
              key={entry.id}
              entry={entry}
              busy={busy}
              onUndo={
                canEdit && canBeUndone(entry, gone)
                  ? () => (erasesGuest(entry) ? setAsking(entry) : void undo(entry))
                  : undefined
              }
            />
          ))}
        </ol>
      )}
      {entries?.length === limit && (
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
