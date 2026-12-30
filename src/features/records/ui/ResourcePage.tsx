"use client";

import { useState } from "react";

import { useRsvpLinks } from "@/features/guests/hooks/useRsvpLinks";
import { EraseGuestDialog } from "@/features/guests/ui/EraseGuestDialog";
import { ExportGuestListPdfButton } from "@/features/guests/ui/ExportGuestListPdfButton";
import { GuestMessageDialog } from "@/features/guests/ui/GuestMessageDialog";
import { RsvpLinkDialog } from "@/features/guests/ui/RsvpLinkDialog";
import { api, type ApiRecord } from "@/shared/client/api";
import type { Guest, ShownGuest } from "@/shared/domain/records";
import { t } from "@/shared/i18n";
import { DownloadCsvLink } from "@/shared/ui/DownloadCsvLink";
import { ListPages } from "@/shared/ui/ListPages";
import { Loading } from "@/shared/ui/Loading";
import { PageTitle } from "@/shared/ui/PageTitle";
import { usePlanner } from "@/shared/ui/PlannerContext";
import { useToast } from "@/shared/ui/Toast";

import { GUESTS_PER_PAGE, useListView, type ListView } from "../hooks/useListView";
import { useResourceList, type ResourceList } from "../hooks/useResourceList";
import { useRowActions } from "../hooks/useRowActions";
import type { ResourceConfig, ResourceKey } from "../model/resource-config";
import { resource } from "../model/resources";
import { NothingFound, NothingYet } from "./list/EmptyList";
import { ListToolbar } from "./list/ListToolbar";
import type { RowsProps } from "./list/RecordRow";
import { RecordsTable } from "./list/RecordsTable";
import { RecordEditor } from "./RecordEditor";

function GuestDownloads({ list: { loading, records } }: { list: ResourceList }) {
  const { currency } = usePlanner();
  return (
    <>
      <DownloadCsvLink
        href={`/api/v1/export/guests?currency=${currency}`}
        hasData={loading ? null : records.length > 0}
      />
      <ExportGuestListPdfButton guests={loading ? null : (records as Guest[])} />
    </>
  );
}

function Heading({ config, list, onAdd }: { config: ResourceConfig; list: ResourceList; onAdd: () => void }) {
  const { canEdit } = usePlanner();
  const isGuests = config.key === "guests";
  return (
    <div className="page-heading">
      <div>
        <p className="eyebrow">{config.eyebrow}</p>
        <PageTitle id="page-title">{config.title}</PageTitle>
        <p className="page-description">{config.description}</p>
      </div>
      <div className={`heading-actions${isGuests ? " guest-actions" : ""}`}>
        {isGuests && <GuestDownloads list={list} />}
        {canEdit && (
          <button className="button button-primary" id="add-button" type="button" onClick={onAdd}>
            <span aria-hidden="true">+</span> {config.phrases.add}
          </button>
        )}
      </div>
    </div>
  );
}

/** The records, or why there are none. */
function ListBody({ view, ...rows }: RowsProps & { view: ListView }) {
  const { loading, error, reload, records } = rows.list;
  const { search, category } = view.choice;
  if (loading) return <Loading error={error} onRetry={reload} />;
  if (records.length === 0) return <NothingYet phrases={rows.config.phrases} />;
  if (view.total > 0) return <RecordsTable view={view} {...rows} />;
  const canClear = search !== "" || category !== "" || view.activeFilters > 0;
  return <NothingFound onClear={canClear ? () => view.change({ search: "", category: "", filters: {} }) : undefined} />;
}

/** The screen of one list: guests, venues, tasks and the rest, by its entry in model/resources.ts. */
export function ResourcePage({ resourceKey }: { resourceKey: ResourceKey }) {
  const { canEdit } = usePlanner();
  const config = resource(resourceKey);
  const showToast = useToast();
  const list = useResourceList(resourceKey);
  const { records, reload, reloadAll } = list;
  const { frame, view } = useListView(resourceKey, list.listed);
  const actions = useRowActions(config, list);
  const links = useRsvpLinks(records as Guest[], reload);
  const [editing, setEditing] = useState<{ record: ApiRecord | null } | null>(null);
  const [erasing, setErasing] = useState<Guest | null>(null);
  const isGuests = resourceKey === "guests";

  async function erase(guest: Guest, keepPlusOne: boolean) {
    await api(`${config.endpoint}/${guest.id}${keepPlusOne ? "?keep_plus_one=true" : ""}`, { method: "DELETE" });
    setErasing(null);
    reload();
    showToast(config.phrases.deleted);
  }

  return (
    <section className="page-content" aria-labelledby="page-title">
      <Heading config={config} list={list} onAdd={() => setEditing({ record: null })} />
      <ListToolbar config={config} view={view} records={records as ShownGuest[]} />
      <div className="list-frame" ref={frame}>
        <ListBody
          view={view}
          config={config}
          list={list}
          actions={actions}
          links={links}
          // As stored, not with its amounts in RON.
          onOpen={({ id }) => setEditing({ record: records.find((record) => record.id === id) ?? null })}
          onDelete={(record) => (isGuests ? setErasing(record as Guest) : void actions.deleteRecord(record.id))}
        />
      </div>
      {!list.loading && view.hasPages && (
        <ListPages
          list={view.page}
          total={view.total}
          size={GUESTS_PER_PAGE}
          onPick={view.goToPage}
          onToggleAll={view.toggleShowAll}
        />
      )}
      {canEdit && (
        <p className="page-footnote">
          {isGuests
            ? t("Changes are saved right away. All but deleting a guest can be reverted from History.")
            : t("Changes are saved right away. Anything can be reverted from History.")}
        </p>
      )}

      {editing && (
        <RecordEditor
          config={config}
          record={editing.record}
          records={records}
          confirmedGuests={list.confirmedGuests}
          readOnly={!canEdit}
          onClose={() => setEditing(null)}
          files={list.files}
          onFilesChanged={list.reloadFiles}
          onSaved={(message, isError) => {
            setEditing(null);
            showToast(message, isError);
            reloadAll();
          }}
        />
      )}
      {links.shown && <RsvpLinkDialog {...links.shown} onClose={links.hideShown} />}
      {actions.asking && (
        <GuestMessageDialog
          writers={actions.asking.writers}
          onAnswer={actions.answerAsked}
          onClose={actions.stopAsking}
        />
      )}
      {erasing && (
        <EraseGuestDialog
          guest={erasing}
          guests={records as Guest[]}
          onConfirm={(keepPlusOne) => erase(erasing, keepPlusOne)}
          onClose={() => setErasing(null)}
        />
      )}
    </section>
  );
}
