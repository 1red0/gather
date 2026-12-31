"use client";

import { useSearchParams } from "next/navigation";
import { type ReactNode, Suspense, useState } from "react";

import { t } from "@/shared/i18n";

import { NothingFound } from "@/features/records/ui/list/EmptyList";
import { dayHeading } from "@/shared/client/format";
import { EmptyArt } from "@/shared/appearance/Look";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { useCanEdit } from "@/shared/ui/PlannerContext";
import { ConfirmDialog } from "@/shared/ui/SmallDialog";
import { Loading } from "@/shared/ui/Loading";
import { PageTitle } from "@/shared/ui/PageTitle";

import { useHistory } from "../hooks/useHistory";
import { addedGuests, byDay, canBeUndone, type Entry, goneFiles } from "../model/changes";
import { HistoryItem } from "./HistoryItem";
import { HistoryTools } from "./HistoryTools";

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

const Day = ({ day, children }: { day: string; children: ReactNode }) => (
  <section aria-labelledby={`day-${day}`}>
    <h2 className="history-day" id={`day-${day}`}>
      {dayHeading(day)}
    </h2>
    <ol className="history-list">{children}</ol>
  </section>
);

/** Why there are no changes to show: still loading, none found, or none made. */
function InsteadOfChanges({ history }: { history: ReturnType<typeof useHistory> }) {
  const { entries, error, reload, filter } = history;
  if (entries === null) return <Loading error={error} onRetry={reload} />;
  if (error) return <ErrorMessage error={error} onRetry={reload} />;
  if (entries.length > 0) return null;
  return filter.isNarrowed ? <NothingFound onClear={filter.clear} /> : <NoChanges />;
}

/** The changes, narrowed at first to the guest whose id is given. */
function Changes({ guest }: { guest: string }) {
  const canEdit = useCanEdit();
  const history = useHistory(guest);
  const { entries, names, busy, first, undo, hasMore, filter } = history;
  const [asking, setAsking] = useState<Entry | null>(null);
  // No confirmation box: an undo is itself a change that can be undone here. Only erasing a guest asks first.
  const askOrUndo = (entry: Entry) => (addedGuests(entry).length > 0 ? setAsking(entry) : void undo(entry));

  const gone = goneFiles(entries ?? []);

  return (
    <>
      <HistoryTools filter={filter} guestName={names?.guests.get(Number(filter.narrowing.guest))} />
      <InsteadOfChanges history={history} />
      {byDay(entries ?? []).map(({ day, entries: ofDay }) => (
        <Day key={day} day={day}>
          {ofDay.map((entry) => (
            <HistoryItem
              key={entry.id}
              entry={entry}
              names={names}
              busy={busy}
              isFirst={entry.id === first}
              onUndo={canEdit && canBeUndone(entry, gone) ? () => askOrUndo(entry) : undefined}
            />
          ))}
        </Day>
      ))}
      {hasMore && (
        <button className="button button-quiet load-more" type="button" onClick={filter.showMore}>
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
    </>
  );
}

/** The guest in the page's address (/history?guest=12), as their form links to it. */
function AskedChanges() {
  const asked = useSearchParams().get("guest") ?? "";
  const guest = /^\d+$/.test(asked) ? asked : "";
  return <Changes key={guest} guest={guest} />;
}

export const History = () => (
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
    {/* The address is only known in the browser. */}
    <Suspense fallback={<Loading error={null} />}>
      <AskedChanges />
    </Suspense>
  </section>
);
