"use client";

import { useState } from "react";

import { useGuestPicks, type GuestPicks } from "@/features/guests/hooks/useGuestPicks";
import { useRsvpLinks } from "@/features/guests/hooks/useRsvpLinks";
import { EraseGuestDialog } from "@/features/guests/ui/EraseGuestDialog";
import { ExportGuestListPdfButton } from "@/features/guests/ui/ExportGuestListPdfButton";
import { ImportGuestsButton } from "@/features/guests/ui/import/ImportGuestsButton";
import { GuestMessageDialog } from "@/features/guests/ui/GuestMessageDialog";
import { SendInvitationDialog } from "@/features/guests/ui/invitations/SendInvitationDialog";
import { PickedBar, PickGuestsButton } from "@/features/guests/ui/picked/PickedBar";
import { UsualTasksButton } from "@/features/tasks/ui/UsualTasks";
import { api, type ApiRecord } from "@/shared/client/api";
import { plainText } from "@/shared/client/format";
import type { Guest, ShownGuest } from "@/shared/domain/records";
import { t } from "@/shared/i18n";
import { useCards } from "@/shared/hooks/useCards";
import { DownloadCsvButton } from "@/shared/ui/DownloadCsvButton";
import { ListPages } from "@/shared/ui/ListPages";
import { Loading } from "@/shared/ui/Loading";
import { MoreActions } from "@/shared/ui/MoreActions";
import { PageTitle } from "@/shared/ui/PageTitle";
import { usePlanner } from "@/shared/ui/PlannerContext";
import { PlannerLink } from "@/shared/ui/PlannerLink";
import { ConfirmDialog } from "@/shared/ui/SmallDialog";
import { useToast } from "@/shared/ui/Toast";

import { useListView, type ListView } from "../hooks/useListView";
import { GUESTS_PER_PAGE } from "../hooks/usePages";
import { useResource } from "../hooks/useResource";
import { useResourceList, type ResourceList } from "../hooks/useResourceList";
import { useRowActions } from "../hooks/useRowActions";
import { useWeddingVenue } from "../hooks/useWeddingVenue";
import type { ResourceConfig, ResourceKey } from "../model/resource-config";
import { NothingFound, NothingYet } from "./list/EmptyList";
import { ListToolbar } from "./list/ListToolbar";
import type { RowsProps } from "./list/RecordRow";
import { TaskParts, TasksDone } from "./list/TaskParts";
import { RecordsTable } from "./list/RecordsTable";
import { RecordEditor } from "./RecordEditor";

function GuestDownloads({ list: { loading, records }, shown }: { list: ResourceList; shown: ApiRecord[] }) {
  const { currency } = usePlanner();
  return (
    <>
      <DownloadCsvButton
        path="/api/v1/export/guests"
        query={{ currency }}
        hasData={loading ? null : records.length > 0}
      />
      <ExportGuestListPdfButton guests={loading ? null : (records as ShownGuest[])} shown={shown as ShownGuest[]} />
    </>
  );
}

function Heading({
  config,
  list,
  picks,
  view,
  onAdd,
}: {
  config: ResourceConfig;
  list: ResourceList;
  picks: GuestPicks;
  view: ListView;
  onAdd: () => void;
}) {
  const { canEdit } = usePlanner();
  const cards = useCards();
  return (
    <div className="page-heading">
      <div>
        <p className="eyebrow">{config.eyebrow}</p>
        <PageTitle id="page-title">{config.title}</PageTitle>
        <p className="page-description">{config.description}</p>
      </div>
      <div className="heading-actions">
        {config.key === "guests" && (
          <MoreActions label={t("More for the guest list")}>
            <PlannerLink className="button button-secondary" href="/invitation">
              {t("The invitation")}
            </PlannerLink>
            <GuestDownloads list={list} shown={view.found} />
            {canEdit && <ImportGuestsButton guests={list.records as Guest[]} onChanged={list.reloadAll} />}
            {cards && <PickGuestsButton picks={picks} hasGuests={list.records.length > 0} />}
          </MoreActions>
        )}
        {canEdit && config.key === "tasks" && !list.loading && (
          <UsualTasksButton tasks={list.records} onAdded={list.reload} />
        )}
        {canEdit && (
          <button className="button button-primary button-add" id="add-button" type="button" onClick={onAdd}>
            <span aria-hidden="true">+</span> <span className="button-label">{config.phrases.add}</span>
          </button>
        )}
      </div>
    </div>
  );
}

/** The records, or why there are none. */
function ListBody({ view, ...rows }: RowsProps & { view: ListView }) {
  const { loading, error, reload, records } = rows.list;
  const { search, category, filters } = view.choice;
  if (loading) return <Loading error={error} onRetry={reload} />;
  if (records.length === 0) return <NothingYet phrases={rows.config.phrases} />;
  if (view.total > 0) return <RecordsTable view={view} {...rows} />;
  const narrowed = search !== "" || Object.values(filters).some(Boolean);
  if (rows.config.key === "tasks" && !narrowed) return <TasksDone part={category} />;
  const canClear = narrowed || category !== "";
  return <NothingFound onClear={canClear ? () => view.change({ search: "", category: "", filters: {} }) : undefined} />;
}

/**
 * Asks before deleting a guest, whom Undo can't bring back, and one of the wedding's places, which guests see on their
 * links.
 */
function DeleteDialog({
  record,
  list,
  isGuests,
  onConfirm,
  onClose,
}: {
  record: ApiRecord;
  list: ResourceList;
  isGuests: boolean;
  /** Whether a guest's plus-one stays on the list. */
  onConfirm: (keepPlusOne: boolean) => Promise<void>;
  onClose: () => void;
}) {
  if (isGuests)
    return (
      <EraseGuestDialog
        guest={record as Guest}
        guests={list.records as Guest[]}
        onConfirm={onConfirm}
        onClose={onClose}
      />
    );
  return (
    <ConfirmDialog
      title={t("Delete {name}?", { name: plainText(record.name) })}
      text={t("Your wedding takes place here, and guests see it on their links. Deleting it takes it off both.")}
      action={t("Delete")}
      danger
      onConfirm={() => onConfirm(false)}
      onClose={onClose}
    />
  );
}

/** Under the list: its pages, what is done to the picked guests, and what can be reverted. */
function ListEnd({
  list,
  view,
  picks,
  isGuests,
}: {
  list: ResourceList;
  view: ListView;
  picks: GuestPicks;
  isGuests: boolean;
}) {
  const { canEdit } = usePlanner();
  return (
    <>
      {!list.loading && view.hasPages && (
        <ListPages
          list={view.page}
          total={view.total}
          size={GUESTS_PER_PAGE}
          onPick={view.goToPage}
          onToggleAll={view.toggleShowAll}
        />
      )}
      {picks.on && <PickedBar picks={picks} guests={list.records as Guest[]} shown={view.found} />}
      {canEdit && (
        <p className="page-footnote">
          {isGuests
            ? t("Changes are saved right away. All but deleting a guest can be reverted from History.")
            : t("Changes are saved right away. Anything can be reverted from History.")}
        </p>
      )}
    </>
  );
}

/** The screen of one list: guests, venues, tasks and the rest, by its entry in model/resources.ts. */
export function ResourcePage({ resourceKey }: { resourceKey: ResourceKey }) {
  const { canEdit } = usePlanner();
  const config = useResource(resourceKey);
  const showToast = useToast();
  const list = useResourceList(resourceKey);
  const { records, reload, reloadAll } = list;
  const { frame, view } = useListView(resourceKey, list);
  const actions = useRowActions(config, list, view.keep);
  const links = useRsvpLinks(records as Guest[], reload);
  const venue = useWeddingVenue(list);
  const [editing, setEditing] = useState<{ record: ApiRecord | null } | null>(null);
  /** What was asked to be deleted, while the page asks whether to. */
  const [erasing, setErasing] = useState<ApiRecord | null>(null);
  const isGuests = resourceKey === "guests";
  const cards = useCards();
  const picks = useGuestPicks(records as Guest[], reloadAll, view.keep);

  async function erase({ id }: ApiRecord, keepPlusOne: boolean) {
    if (isGuests) {
      await api(`${config.endpoint}/${id}${keepPlusOne ? "?keep_plus_one=true" : ""}`, { method: "DELETE" });
      reload();
      showToast(config.phrases.deleted);
    } else await actions.deleteRecord(id);
    setErasing(null);
  }

  /** A new guest is on the last page of the list: the message leads there. */
  const sayAdded = ({ id, name }: ApiRecord) =>
    showToast(t("Added to the list: {name}.", { name: plainText(name) }), false, {
      label: t("Show in the list"),
      onClick: () => view.showRecord(id),
    });

  return (
    <section className="page-content" aria-labelledby="page-title">
      <Heading config={config} list={list} picks={picks} view={view} onAdd={() => setEditing({ record: null })} />
      <ListToolbar config={config} view={view} records={records}>
        {isGuests && !cards && <PickGuestsButton picks={picks} hasGuests={records.length > 0} />}
      </ListToolbar>
      {resourceKey === "tasks" && <TaskParts tasks={list.listed} view={view} />}
      <div className="list-frame" ref={frame}>
        <ListBody
          view={view}
          config={config}
          list={list}
          actions={actions}
          links={links}
          picks={picks.on ? picks : undefined}
          // As stored, not with its amounts in RON.
          onOpen={({ id }) => setEditing({ record: records.find((record) => record.id === id) ?? null })}
          onPick={venue.pick}
          onDelete={(record) =>
            isGuests || list.isPicked(record.id) ? setErasing(record) : void actions.deleteRecord(record.id)
          }
        />
      </div>
      <ListEnd list={list} view={view} picks={picks} isGuests={isGuests} />
      {editing && (
        <RecordEditor
          config={config}
          record={editing.record}
          records={records}
          confirmedGuests={list.confirmedGuests}
          readOnly={!canEdit}
          onClose={() => setEditing(null)}
          onChanged={reloadAll}
          files={list.files}
          onFilesChanged={list.reloadFiles}
          onSaved={(message, isError, added) => {
            if (editing.record) view.keep([editing.record.id]);
            setEditing(null);
            reloadAll();
            if (isGuests && added) return sayAdded(added);
            if (resourceKey === "venues" && added && venue.offer(added)) return;
            showToast(message, isError);
          }}
        />
      )}
      {links.shown && <SendInvitationDialog {...links} {...links.shown} onClose={links.close} />}
      {actions.asking && (
        <GuestMessageDialog
          writers={actions.asking.writers}
          onAnswer={actions.answerAsked}
          onClose={actions.stopAsking}
        />
      )}
      {erasing && (
        <DeleteDialog
          record={erasing}
          list={list}
          isGuests={isGuests}
          onConfirm={(keepPlusOne) => erase(erasing, keepPlusOne)}
          onClose={() => setErasing(null)}
        />
      )}
    </section>
  );
}
