"use client";

import type { Guest, PaidRecord, PlannerData, ShownGuest, Task, VenueChoice } from "@/shared/domain/records";
import { useCallback, useMemo, useRef, useState } from "react";

import { api, type ApiRecord } from "@/shared/client/api";
import { pageData, paymentLinesFor } from "@/features/expenses/model/expenses";
import { CLIPBOARD_WAIT_MS, copyNow, settleWithin, startClipboardWrite } from "@/shared/client/clipboard";
import {
  activeFilterCount,
  applyFilters,
  LIST_FILTERS,
  rsvpLinkState,
  type FilterState,
  type ListFilter,
} from "../model/filters";
import { formatDateTime } from "@/shared/client/format";
import {
  findPartner,
  isSpecialGuest,
  paidTableOf,
  resource,
  weddingPartyFirst,
  type ResourceKey,
} from "../model/resources";
import { recordMatches } from "../model/list-search";
import { sortValue } from "../model/record-text";
import { sortItems } from "@/shared/client/sort";
import { pageOf } from "@/shared/client/pages";
import { recordInRon, usesEur } from "@/features/expenses/model/item-money";
import { compareVenues } from "@/features/expenses/model/venue-choice";
import { findDeleteEntry } from "@/shared/client/undo";
import { FALLBACK_RATE } from "@/shared/domain/currency";
import { t, tn } from "@/shared/i18n";
import { loadList, type ListData } from "../model/list-data";

import { FilesBadge } from "@/features/attachments/ui/Attachments";
import { Cell, NoteLine, PaymentCell, WebLink } from "./ListCells";
import { GuestName, RsvpSelector } from "@/features/guests/ui/GuestCells";
import { VenueCell } from "@/features/expenses/ui/VenueCell";
import { EmptyArt } from "@/shared/appearance/Look";
import { usePlanner } from "@/shared/ui/PlannerContext";

import { DownloadCsvLink } from "@/shared/ui/DownloadCsvLink";
import { ExportGuestListPdfButton } from "@/features/guests/ui/ExportGuestListPdfButton";
import { NavIcon } from "@/shared/ui/Icons";
import { ListPages } from "@/shared/ui/ListPages";

import { RecordEditor } from "./RecordEditor";
import { RsvpLinkDialog } from "@/features/guests/ui/RsvpLinkDialog";
import { SearchBox } from "@/shared/ui/SearchBox";
import { ConfirmDialog } from "@/shared/ui/SmallDialog";
import { PhoneSort, SortHeader, useSort } from "@/shared/ui/Sortable";
import { useToast } from "@/shared/ui/Toast";
import { useAttachments } from "@/features/attachments/hooks/useAttachments";
import { Loading } from "@/shared/ui/Loading";
import { PageTitle } from "@/shared/ui/PageTitle";
import { useToastAction } from "@/shared/hooks/useAction";
import { useLoaded } from "@/shared/hooks/useLoaded";
import { useUndoChange } from "@/shared/hooks/useUndo";

const NOT_YET: ListData = { records: [] };
/** Guests shown at a time; the other lists are short and show everything. */
const GUESTS_PER_PAGE = 25;
/** Columns that render something meaningful even without a value. */
const ALWAYS_SHOWN = new Set(["payment_status", "due_date", "done", "rsvp_status", "ceremonies", "team_menus"]);

export function ResourcePage({ resourceKey }: { resourceKey: ResourceKey }) {
  const { canEdit, currency, exchangeRate } = usePlanner();
  const config = resource(resourceKey);
  const showToast = useToast();
  const { run } = useToastAction();
  const rate = exchangeRate?.rate ?? FALLBACK_RATE.rate;
  const hasPayments = config.fields.some((field) => field.name === "payments");
  const table = paidTableOf(resourceKey);
  const { files, reload: reloadFiles } = useAttachments(table !== null);
  const load = useCallback(() => loadList(resourceKey), [resourceKey]);
  const { data, setData, error, reload } = useLoaded(load, t("Could not load this list."));
  const { records, party } = data ?? NOT_YET;
  const confirmedGuests = useMemo(
    () => (party?.guests ?? []).filter((guest) => guest.rsvp_status === "yes").length,
    [party],
  );
  // Amounts in EUR wait for today's rate instead of showing at a wrong one first.
  const loading = data === null || (hasPayments && !exchangeRate && usesEur(records as PaidRecord[]));
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [filterState, setFilterState] = useState<FilterState>({});
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [editing, setEditing] = useState<{ record: ApiRecord | null } | null>(null);
  const [erasing, setErasing] = useState<Guest | null>(null);
  /** The guest whose RSVP link is being fetched. */
  const [copyingLink, setCopyingLink] = useState<number | null>(null);
  const [linkShown, setLinkShown] = useState<{ name: string; url: string } | null>(null);
  const [savingRsvp, setSavingRsvp] = useState<number | null>(null);
  const [savingTask, setSavingTask] = useState<number | null>(null);

  const { sort, setSort, toggle: toggleSort } = useSort();
  const reloadAll = useCallback(() => {
    reload();
    reloadFiles();
  }, [reload, reloadFiles]);
  const sayUndo = useUndoChange(reloadAll);

  // Prices and payments in RON, at today's rate or the item's own, so items in EUR list, sort and
  // read like the rest; the editor gets the record as stored.
  const listed: ApiRecord[] = useMemo(
    () => (hasPayments ? (records as PaidRecord[]).map((record) => recordInRon(record, rate, currency)) : records),
    [records, hasPayments, rate, currency],
  );

  const payments = hasPayments ? paymentLinesFor(resourceKey, listed as PlannerData[typeof resourceKey], party) : null;
  const venueOptions = new Map(
    (resourceKey === "venues" ? compareVenues(pageData("venues", listed as VenueChoice[], party)) : []).flatMap(
      ({ options }) => options.map((option) => [option.venue.id, option] as const),
    ),
  );

  // Built on each render so the labels follow the chosen language.
  const listFilters: ListFilter[] = LIST_FILTERS[resourceKey]?.() ?? [];
  const activeFilters = activeFilterCount(listFilters, filterState);

  const filtered = useMemo(() => {
    const query = search.trim();
    const matching = listed.filter((record) => {
      const matchesQuery = !query || recordMatches(record, resource(resourceKey), query);
      const matchesCategory = !category || !config.filter || record[config.filter] === category;
      return matchesQuery && matchesCategory;
    });
    const filters = LIST_FILTERS[resourceKey]?.() ?? [];
    if (resourceKey !== "guests") return sortItems(matching, sort, sortValue);
    const found = applyFilters(matching as ShownGuest[], filters, filterState);
    // The wedding party opens the guest list, unless a search or a sorted column sets the order.
    return sortItems(query ? found : weddingPartyFirst(found), sort, sortValue);
  }, [listed, search, category, config.filter, resourceKey, filterState, sort]);

  // Another search, filter or order starts from its first page; clearing it goes back to the page before.
  const view = JSON.stringify([search.trim(), category, filterState, sort]);
  const [showAll, setShowAll] = useState(false);
  const [chosenPage, setChosenPage] = useState({ view, page: 1 });
  const list = useRef<HTMLDivElement>(null);
  const shown = pageOf(
    filtered,
    chosenPage.view === view ? chosenPage.page : 1,
    resourceKey === "guests" && !showAll ? GUESTS_PER_PAGE : Math.max(1, filtered.length),
  );
  function goToPage(page: number) {
    setChosenPage({ view, page });
    list.current?.scrollIntoView({ block: "start" });
  }

  function toggleShowAll() {
    setShowAll(!showAll);
    goToPage(1);
  }

  const setFilter = (key: string, value: string) => setFilterState((current) => ({ ...current, [key]: value }));

  async function updateRsvp(guest: Guest, status: string) {
    setSavingRsvp(guest.id);
    await run(async () => {
      await api(`/api/v1/guests/${guest.id}/rsvp`, { method: "PATCH", body: { status } });
      showToast(t("RSVP updated for the guest and their plus-one."));
    }, t("Could not update RSVP."));
    setSavingRsvp(null);
    reload();
  }

  async function toggleTask(task: Task) {
    const done = !task.done;
    // Tick the box right away; undo the tick if saving fails.
    const setDone = (value: boolean) =>
      setData(
        (current) =>
          current && {
            ...current,
            records: current.records.map((record) => (record.id === task.id ? { ...record, done: value } : record)),
          },
      );
    setDone(done);
    setSavingTask(task.id);
    const saved = await run(
      () => api(`${config.endpoint}/${task.id}`, { method: "PATCH", body: { done } }),
      t("Could not update the task."),
    );
    if (saved) reload();
    else setDone(!done);
    setSavingTask(null);
  }

  async function copyRsvpLink(guest: Guest) {
    if (copyingLink !== null) return;
    const rsvpUrl = (token: unknown) => `${window.location.origin}/rsvp/${token}`;
    const sayCopied = () =>
      showToast(t("RSVP link for {name} copied. Send it by message or email.", { name: guest.name }));

    // A link made before came with the list: copy it during the tap itself,
    // the only moment an iPhone surely allows it.
    const known = guest.rsvp_token ?? findPartner(guest, records as Guest[])?.rsvp_token;
    if (known && copyNow(rsvpUrl(known))) return sayCopied();

    setCopyingLink(guest.id);
    await run(async () => {
      // Handing the clipboard a promise of the link starts the copy now, inside
      // the tap, and fills it in once the link arrives. Some browsers refuse
      // that or leave it pending for good, so it is never awaited without a limit.
      const link = api<{ token: string }>(`/api/v1/guests/${guest.id}/rsvp-link`, { method: "POST" }).then(
        ({ token }) => rsvpUrl(token),
      );
      const written = startClipboardWrite(link);
      const url = await link;
      // The guest now has a link: show it in the list straight away.
      reload();
      if (copyNow(url) || (await settleWithin(written, CLIPBOARD_WAIT_MS))) sayCopied();
      // Show the link with its own Copy and Share buttons, which work from a fresh tap.
      else setLinkShown({ name: guest.name, url });
    }, t("Could not create the RSVP link."));
    setCopyingLink(null);
  }

  /** Everyone a guest's deletion takes along: whoever is linked to them, in either direction. */
  const linkedTo = (guest: Guest) =>
    (records as Guest[]).find((other) => other.id === guest.partner_id || other.partner_id === guest.id);

  /** Unlike the rest, a deleted guest is erased from the history too, so this asks first and offers no Undo. */
  async function eraseGuest(guest: Guest) {
    await api(`${config.endpoint}/${guest.id}`, { method: "DELETE" });
    setErasing(null);
    reload();
    showToast(config.phrases.deleted);
  }

  async function deleteRecord(id: number) {
    // No "are you sure?" box: the delete happens at once and the message
    // offers Undo, which restores it (the same as Undo on the History page).
    await run(async () => {
      await api(`${config.endpoint}/${id}`, { method: "DELETE" });
      reloadAll();
      sayUndo(config.phrases.deleted, await findDeleteEntry(id));
    }, t("Could not delete this item."));
  }

  const isVenues = resourceKey === "venues";
  const isGuests = resourceKey === "guests";
  const isEmpty = !loading && filtered.length === 0;

  return (
    <section className="page-content" aria-labelledby="page-title">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{config.eyebrow}</p>
          <PageTitle id="page-title">{config.title}</PageTitle>
          <p className="page-description">{config.description}</p>
        </div>
        <div className={`heading-actions${isGuests ? " guest-actions" : ""}`}>
          {isGuests && (
            <>
              <DownloadCsvLink
                href={`/api/v1/export/guests?currency=${currency}`}
                hasData={loading ? null : records.length > 0}
              />
              <ExportGuestListPdfButton guests={loading ? null : (records as Guest[])} />
            </>
          )}
          {canEdit && (
            <button
              className="button button-primary"
              id="add-button"
              type="button"
              onClick={() => setEditing({ record: null })}
            >
              <span aria-hidden="true">+</span> {config.phrases.add}
            </button>
          )}
        </div>
      </div>

      <div className="toolbar">
        <SearchBox
          label={t("Search this list")}
          placeholder={t("Search this list...")}
          value={search}
          onChange={setSearch}
        />
        {config.filterOptions && (
          <label className="filter-control">
            <span className="visually-hidden">{t("Filter list")}</span>
            <select value={category} onChange={(event) => setCategory(event.target.value)}>
              <option value="">{config.phrases.allFilter}</option>
              {config.filterOptions.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        )}
        <PhoneSort columns={config.columns} sort={sort} onChange={setSort} />
        {listFilters.length > 0 && (
          <button
            className={`button button-secondary filter-toggle${activeFilters ? " has-active" : ""}`}
            type="button"
            aria-expanded={filtersOpen}
            aria-controls="list-filters"
            onClick={() => setFiltersOpen((open) => !open)}
          >
            <NavIcon name="filter" />
            {t("Filters")}
            {activeFilters > 0 && <span className="filter-count">{activeFilters}</span>}
          </button>
        )}
        {activeFilters > 0 && (
          <button className="link-button" type="button" onClick={() => setFilterState({})}>
            {t("Clear filters")}
          </button>
        )}
        <span className="record-count" aria-live="polite">
          {tn(filtered.length, "{n} record", "{n} records")}
        </span>
      </div>

      {listFilters.length > 0 && filtersOpen && (
        <div className="filter-panel" id="list-filters" role="group" aria-label={t("Filters")}>
          {listFilters.map((filter) => {
            const value = filterState[filter.key] ?? "";
            const options = filter.options(records as ShownGuest[]);
            return (
              <label key={filter.key} className={`filter-field${value ? " is-active" : ""}`}>
                <span>{filter.label}</span>
                <select value={value} onChange={(event) => setFilter(filter.key, event.target.value)}>
                  <option value="">{filter.allLabel}</option>
                  {options.map(([optionValue, label]) => (
                    <option key={optionValue} value={optionValue}>
                      {label}
                    </option>
                  ))}
                  {/* Keep a chosen value visible even if no record has it any more (e.g. a table emptied). */}
                  {value && !options.some(([optionValue]) => optionValue === value) && (
                    <option value={value}>{value}</option>
                  )}
                </select>
              </label>
            );
          })}
        </div>
      )}
      {listFilters.length > 0 && !filtersOpen && activeFilters > 0 && (
        <ul className="filter-chips" aria-label={t("Active filters")}>
          {listFilters
            .filter((filter) => filterState[filter.key])
            .map((filter) => {
              const value = filterState[filter.key];
              const label =
                filter.options(records as ShownGuest[]).find(([optionValue]) => optionValue === value)?.[1] ?? value;
              return (
                <li key={filter.key}>
                  <button
                    className="filter-chip"
                    type="button"
                    aria-label={t("Remove filter {filter}", { filter: `${filter.label}: ${label}` })}
                    onClick={() => setFilter(filter.key, "")}
                  >
                    <span>
                      {filter.label}: <strong>{label}</strong>
                    </span>
                    <span aria-hidden="true">×</span>
                  </button>
                </li>
              );
            })}
        </ul>
      )}

      <div className="list-frame" ref={list}>
        {loading && <Loading error={error} onRetry={reload} />}
        {!loading && !isEmpty && (
          <div className="table-scroll">
            <table className={`records-table records-${resourceKey}${isVenues ? " venue-table" : ""}`}>
              <thead>
                <tr>
                  {config.columns.map(([field, label]) => (
                    <SortHeader key={field} field={field} label={label} sort={sort} onToggle={toggleSort} />
                  ))}
                  <th scope="col">{t("Actions")}</th>
                </tr>
              </thead>
              <tbody>
                {shown.items.map((record) => (
                  <tr key={record.id} className={record.done ? "is-done" : undefined}>
                    {config.columns.map(([field, label], column) => (
                      <td
                        key={field}
                        data-label={label}
                        className={`cell-${field}${isVenues ? " venue-cell" : ""}${
                          !ALWAYS_SHOWN.has(field) && (record[field] == null || record[field] === "") && !isVenues
                            ? " is-empty"
                            : ""
                        }`}
                      >
                        {field === "done" ? (
                          <label className="task-check">
                            <input
                              type="checkbox"
                              checked={Boolean(record.done)}
                              disabled={!canEdit || savingTask === record.id}
                              onChange={() => toggleTask(record as Task)}
                            />
                            <span className="visually-hidden">
                              {record.done
                                ? t('Mark "{title}" as not done', { title: String(record.title) })
                                : t('Mark "{title}" as done', { title: String(record.title) })}
                            </span>
                          </label>
                        ) : field === "rsvp_status" ? (
                          <RsvpSelector
                            guest={record as Guest}
                            disabled={savingRsvp === record.id}
                            readOnly={!canEdit}
                            onChange={(status) => updateRsvp(record as Guest, status)}
                          />
                        ) : isGuests && field === "name" ? (
                          <GuestName guest={record as ShownGuest} />
                        ) : field === "payment_status" ? (
                          <PaymentCell line={payments?.get(record.id)} option={venueOptions.get(record.id)} />
                        ) : isVenues ? (
                          <VenueCell
                            venue={record as VenueChoice}
                            field={field}
                            confirmedGuests={confirmedGuests}
                            badge={column === 0 && table && <FilesBadge files={files} table={table} id={record.id} />}
                          />
                        ) : (
                          <Cell record={record} field={field} />
                        )}
                        {column === 0 && table && !isVenues && (
                          <FilesBadge files={files} table={table} id={record.id} />
                        )}
                        {column === 0 && (
                          <WebLink className="record-link" url={record.link}>
                            {t("Open link")}
                          </WebLink>
                        )}
                        {column === 0 && resourceKey !== "tasks" && <NoteLine notes={record.notes} />}
                      </td>
                    ))}
                    <td className="cell-actions">
                      <div className="row-actions">
                        {/* The couple and godparents always attend: no RSVP link for them. */}
                        {canEdit &&
                          isGuests &&
                          !isSpecialGuest(String(record.guest_type)) &&
                          (() => {
                            // Coloured by state: grey (no link yet), amber (link created, no reply), green (replied).
                            const linkState = rsvpLinkState(record as Guest, records as Guest[]);
                            const stateText = {
                              none: t("No link yet"),
                              sent: t("Link created, no online reply"),
                              replied: t("Replied online"),
                            }[linkState];
                            return (
                              <button
                                className={`action-button icon-action rsvp-link-action is-${linkState}`}
                                type="button"
                                aria-label={`${t("RSVP link")}: ${stateText}`}
                                title={
                                  linkState === "replied"
                                    ? t("Replied {when}. Click to copy their RSVP link.", {
                                        when: formatDateTime(Number(record.rsvp_responded_at)),
                                      })
                                    : linkState === "sent"
                                      ? t("Link created, no reply yet. Click to copy it again.")
                                      : t("Copy a private link the guest can use to answer")
                                }
                                aria-busy={copyingLink === record.id}
                                onClick={() => copyRsvpLink(record as Guest)}
                              >
                                <NavIcon name="link" />
                                {linkState === "replied" && (
                                  <span className="replied" aria-hidden="true">
                                    ✓
                                  </span>
                                )}
                                <span className="action-text">{t("RSVP link")}</span>
                              </button>
                            );
                          })()}
                        {canEdit ? (
                          <button
                            className="action-button icon-action"
                            type="button"
                            title={t("Edit")}
                            aria-label={t("Edit")}
                            onClick={() => setEditing({ record: records.find(({ id }) => id === record.id) ?? record })}
                          >
                            <NavIcon name="edit" />
                            <span className="action-text">{t("Edit")}</span>
                          </button>
                        ) : (
                          <button
                            className="action-button icon-action"
                            type="button"
                            title={t("Details")}
                            aria-label={t("Details")}
                            onClick={() => setEditing({ record: records.find(({ id }) => id === record.id) ?? record })}
                          >
                            <NavIcon name="eye" />
                            <span className="action-text">{t("Details")}</span>
                          </button>
                        )}
                        {canEdit && (
                          <button
                            className="action-button icon-action delete"
                            type="button"
                            title={t("Delete")}
                            aria-label={t("Delete")}
                            onClick={() => (isGuests ? setErasing(record as Guest) : deleteRecord(record.id))}
                          >
                            <NavIcon name="trash" />
                            <span className="action-text">{t("Delete")}</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {isEmpty && (
          <div className="empty-state">
            {records.length === 0 ? (
              <EmptyArt
                plain={
                  <span className="empty-mark" aria-hidden="true">
                    +
                  </span>
                }
              />
            ) : (
              <span className="empty-mark" aria-hidden="true">
                <span className="search-icon" />
              </span>
            )}
            <h2>{records.length === 0 ? config.phrases.empty : t("No matches found")}</h2>
            <p>{records.length === 0 ? config.phrases.emptyHint : t("Try another search or clear the filters.")}</p>
            {records.length > 0 && (search || activeFilters > 0) && (
              <button
                className="button button-secondary"
                type="button"
                onClick={() => {
                  setSearch("");
                  setFilterState({});
                }}
              >
                {t("Show everything")}
              </button>
            )}
          </div>
        )}
      </div>
      {!loading && resourceKey === "guests" && filtered.length > GUESTS_PER_PAGE && (
        <ListPages
          list={shown}
          total={filtered.length}
          size={GUESTS_PER_PAGE}
          onPick={goToPage}
          onToggleAll={toggleShowAll}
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
          confirmedGuests={confirmedGuests}
          readOnly={!canEdit}
          onClose={() => setEditing(null)}
          files={files}
          onFilesChanged={reloadFiles}
          onSaved={(message, isError) => {
            setEditing(null);
            showToast(message, isError);
            reloadAll();
          }}
        />
      )}
      {linkShown && <RsvpLinkDialog name={linkShown.name} url={linkShown.url} onClose={() => setLinkShown(null)} />}
      {erasing && (
        <ConfirmDialog
          title={t("Delete {name}?", { name: erasing.name })}
          text={
            linkedTo(erasing)
              ? t(
                  "{name} is deleted with them. Everything about both is erased, from the history too. This can't be undone.",
                  { name: String(linkedTo(erasing)?.name) },
                )
              : t("Everything about them is erased, from the history too. This can't be undone.")
          }
          action={t("Delete permanently")}
          danger
          onConfirm={() => eraseGuest(erasing)}
          onClose={() => setErasing(null)}
        />
      )}
    </section>
  );
}
