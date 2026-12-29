"use client";

import { useCallback, useEffect, useMemo, useState, type DragEvent } from "react";

import { api, listAll, type ApiRecord } from "@/lib/client/api";
import { hasSeatedGuests } from "@/lib/client/downloads";
import { matchesSearch } from "@/lib/client/guest-search";
import { choiceLabel, resource } from "@/lib/client/resources";
import { compareTables } from "@/lib/domain/enums";
import { buildParties, menuCounts, seatsFor, tableTitle, type Party } from "@/lib/client/seating";
import { findChangeEntry, findDeleteEntry, undoChange } from "@/lib/client/undo";
import { t, tn, tServer } from "@/lib/i18n";

import { DownloadCsvLink } from "./DownloadCsvLink";
import { ExportSeatingPdfButton } from "./ExportSeatingPdfButton";
import { NavIcon } from "./Icons";
import { MenuIcon } from "./MenuIcon";
import { EmptyArt, TableSeats } from "./Look";
import { useCanEdit } from "./PlannerContext";
import { RecordEditor } from "./RecordEditor";
import { RoomPlan } from "./RoomPlan";
import { SearchBox } from "./SearchBox";
import { useToast } from "./Toast";
import { Loading } from "./Loading";
import { PageTitle } from "./PageTitle";

const TABLES_VIEW_KEY = "gather.tablesView";

function storedTablesView(): string | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage.getItem(TABLES_VIEW_KEY);
  } catch {
    return null;
  }
}

function PartyChip({
  party,
  selected,
  onSelect,
  readOnly,
}: {
  party: Party;
  selected: boolean;
  onSelect: (party: Party) => void;
  readOnly: boolean;
}) {
  const names = party.members.map((member) => member.name).join(" & ");
  const veg = party.members.filter((member) => member.menu_type === "vegetarian").length;
  const pending = party.members.some((member) => member.rsvp_status === "pending");
  const details = (
    <>
      <span className="party-name">{names}</span>
      <span className="party-meta">
        {party.seats > 1 && <span className="tag">{tn(party.seats, "{n} seat", "{n} seats")}</span>}
        {party.children > 0 && (
          <span className="tag tag-children">{tn(party.children, "{n} child", "{n} children")}</span>
        )}
        {veg > 0 && <span className="tag tag-veg">{veg > 1 ? `${veg} ${t("veg")}` : t("veg")}</span>}
        {pending && <span className="tag tag-pending">{t("awaiting reply")}</span>}
        {party.declined && <span className="tag">{t("declined")}</span>}
      </span>
    </>
  );
  if (readOnly) {
    return <div className={`party-chip is-static${party.declined ? " is-declined" : ""}`}>{details}</div>;
  }
  return (
    <button
      type="button"
      className={`party-chip${selected ? " is-selected" : ""}${party.locked ? " is-locked" : ""}${party.declined ? " is-declined" : ""}`}
      draggable={!party.locked}
      aria-pressed={selected}
      disabled={party.locked}
      title={
        party.locked
          ? t("The couple and godparents always sit at the wedding party table")
          : t("Drag to a table, or tap and then choose a table")
      }
      onDragStart={(event: DragEvent) => {
        event.dataTransfer.setData("text/plain", String(party.holder.id));
        event.dataTransfer.effectAllowed = "move";
      }}
      onClick={() => onSelect(party)}
    >
      {details}
    </button>
  );
}

export function Seating() {
  const showToast = useToast();
  const canEdit = useCanEdit();
  const [tables, setTables] = useState<ApiRecord[] | null>(null);
  const [guests, setGuests] = useState<ApiRecord[]>([]);
  const [selected, setSelected] = useState<Party | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  // Phones show one list at a time.
  const [view, setView] = useState<"guests" | "tables">("guests");
  // The tables as cards, or on a plan of the room (remembered on this device).
  // Read once on the client; the switch only shows after the tables load, so the server's "list" never shows.
  const [tablesView, setTablesView] = useState<"list" | "plan">(() =>
    storedTablesView() === "plan" ? "plan" : "list",
  );
  const chooseTablesView = (next: "list" | "plan") => {
    setTablesView(next);
    try {
      window.localStorage.setItem(TABLES_VIEW_KEY, next);
    } catch {
      // Private browsing may refuse storage; the choice then lasts for this visit.
    }
  };
  const [rsvpFilter, setRsvpFilter] = useState<"all" | "yes" | "pending">("all");
  const [openTables, setOpenTables] = useState<Set<number>>(new Set());
  const [pickedTable, setPickedTable] = useState("");
  const [busy, setBusy] = useState(false);
  // The table being added (record null) or edited.
  const [editing, setEditing] = useState<{ record: ApiRecord | null } | null>(null);
  const tablesConfig = resource("tables");
  const [reloadCount, setReloadCount] = useState(0);
  const reload = useCallback(() => setReloadCount((count) => count + 1), []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([listAll("/api/v1/tables"), listAll("/api/v1/guests")])
      .then(([loadedTables, loadedGuests]) => {
        if (cancelled) return;
        setTables(loadedTables.sort(compareTables));
        setGuests(loadedGuests);
      })
      .catch(
        (error) =>
          !cancelled && showToast(tServer((error as Error).message) || t("Could not load the seating plan."), true),
      );
    return () => {
      cancelled = true;
    };
  }, [reloadCount, showToast]);

  const parties = useMemo(() => buildParties(guests), [guests]);
  const query = search.trim();
  const matches = (party: Party) => party.members.some((member) => matchesSearch(member.name, query));
  const matchesRsvp = (party: Party) =>
    rsvpFilter === "all" || party.members.some((member) => member.rsvp_status === rsvpFilter);
  const unseatedAll = parties.filter((party) => party.tableId == null && !party.declined);
  const unseated = unseatedAll.filter((party) => matches(party) && matchesRsvp(party));
  const unseatedCount = unseatedAll.reduce((sum, party) => sum + party.seats, 0);
  const freeSeats = (table: ApiRecord) =>
    Number(table.capacity) - seatsFor(guests.filter((guest) => guest.table_id === table.id));
  const toggleTable = (id: number) =>
    setOpenTables((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const declinedCount = parties.filter((party) => party.tableId == null && party.declined).length;

  async function move(holderId: number, tableId: number | null) {
    const party = parties.find((item) => item.holder.id === holderId);
    if (!party || party.locked || party.tableId === tableId) return;
    if (tableId != null) {
      const table = tables?.find((item) => item.id === tableId);
      const free = table ? freeSeats(table) : 0;
      if (free < party.seats) {
        showToast(
          t("{table} has {free}; this needs {n}.", {
            table: table ? tableTitle(table) : t("That table"),
            free: tn(Math.max(0, free), "{n} free seat", "{n} free seats"),
            n: party.seats,
          }),
          true,
        );
        return;
      }
    }
    setBusy(true);
    try {
      await api(`/api/v1/guests/${holderId}`, { method: "PATCH", body: { table_id: tableId } });
      const table = tables?.find((item) => item.id === tableId);
      const entryId = await findChangeEntry("update", holderId).catch(() => null);
      showToast(
        table
          ? `${party.members.map((m) => m.name).join(" & ")} → ${tableTitle(table)}`
          : t("{name} is no longer seated.", { name: party.members[0].name }),
        false,
        entryId === null ? undefined : { label: t("Undo"), onClick: () => undoLast(entryId) },
      );
      setSelected(null);
      setPickedTable("");
      reload();
    } catch (error) {
      showToast(tServer((error as Error).message) || t("Could not move the guest."), true);
    } finally {
      setBusy(false);
    }
  }

  async function deleteTable(table: ApiRecord) {
    const seated = parties.filter((party) => party.tableId === table.id).reduce((sum, party) => sum + party.seats, 0);
    const warning =
      seated > 0
        ? ` ${tn(seated, "{n} guest from it has no table now.", "{n} guests from it have no table now.")}`
        : "";
    // Deleted at once; the message offers Undo instead of asking first.
    try {
      await api(`/api/v1/tables/${table.id}`, { method: "DELETE" });
      if (selected?.tableId === table.id) setSelected(null);
      reload();
      const entryId = await findDeleteEntry(table.id).catch(() => null);
      const undo = entryId === null ? undefined : { label: t("Undo"), onClick: () => undoLast(entryId) };
      showToast(`${tablesConfig.phrases.deleted}${warning}`, false, undo);
    } catch (error) {
      showToast(tServer((error as Error).message) || t("Could not delete this item."), true);
    }
  }

  async function undoLast(entryId: number) {
    try {
      await undoChange(entryId);
      showToast(t("Change undone."));
      reload();
    } catch (error) {
      showToast(tServer((error as Error).message) || t("Could not undo this change."), true);
    }
  }

  const dropProps = (target: string, tableId: number | null) => ({
    onDragOver: (event: DragEvent) => {
      event.preventDefault();
      if (dropTarget !== target) setDropTarget(target);
    },
    onDragLeave: () => setDropTarget((current) => (current === target ? null : current)),
    onDrop: (event: DragEvent) => {
      event.preventDefault();
      setDropTarget(null);
      const holderId = Number(event.dataTransfer.getData("text/plain"));
      if (holderId) void move(holderId, tableId); // move() shows its own errors
    },
  });

  const select = (party: Party) => {
    setPickedTable("");
    setSelected((current) => (current?.key === party.key ? null : party));
  };

  return (
    <section className="page-content seating-page" aria-labelledby="seating-title">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{t("A PLACE FOR EVERYONE")}</p>
          <PageTitle id="seating-title">{t("Tables & seating")}</PageTitle>
          <p className="page-description">
            {canEdit
              ? t(
                  "Add your tables, then drag guests onto them, or tap a guest and choose a table. Plus-ones always move together.",
                )
              : t("See who sits at each table, and who has no seat yet.")}
          </p>
        </div>
        <div className="heading-actions seating-actions no-print">
          {canEdit && (
            <button className="button button-primary" type="button" onClick={() => setEditing({ record: null })}>
              <span aria-hidden="true">+</span> {tablesConfig.phrases.add}
            </button>
          )}
          <DownloadCsvLink href="/api/v1/export/seating" hasData={tables && hasSeatedGuests(tables, guests)} />
          <ExportSeatingPdfButton tables={tables} guests={guests} />
        </div>
      </div>

      {tables === null ? (
        <Loading variant="cards" rows={3} />
      ) : tables.length === 0 ? (
        <div className="empty-state list-frame">
          <EmptyArt />
          <h2>{t("No tables yet")}</h2>
          <p>{t("Add tables first, then seat your guests here.")}</p>
        </div>
      ) : (
        <>
          <div className="seating-tabs no-print" role="tablist" aria-label={t("Show")}>
            <button type="button" role="tab" aria-selected={view === "guests"} onClick={() => setView("guests")}>
              {t("Not seated")} <span>{unseatedCount}</span>
            </button>
            <button type="button" role="tab" aria-selected={view === "tables"} onClick={() => setView("tables")}>
              {t("Tables")} <span>{tables.length}</span>
            </button>
          </div>
          <div className={`seating-layout show-${view}${selected ? " has-selection" : ""}`}>
            <aside
              className={`unseated-panel no-print${dropTarget === "unseated" ? " is-drop-target" : ""}`}
              aria-label={t("Guests without a table")}
              {...(canEdit ? dropProps("unseated", null) : {})}
            >
              <div className="unseated-heading">
                <h2>{t("Not seated")}</h2>
                <span className="count-pill">{unseatedCount}</span>
              </div>
              <div className="filter-chips" role="radiogroup" aria-label={t("Filter by RSVP")}>
                {(
                  [
                    ["all", "All"],
                    ["yes", "Coming"],
                    ["pending", "Awaiting reply"],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={rsvpFilter === value}
                    onClick={() => setRsvpFilter(value)}
                  >
                    {t(label)}
                  </button>
                ))}
              </div>
              <SearchBox
                label={t("Find a guest")}
                placeholder={t("Find a guest...")}
                value={search}
                onChange={setSearch}
              />
              <div className="party-list">
                {unseated.length ? (
                  unseated.map((party) => (
                    <PartyChip
                      key={party.key}
                      party={party}
                      selected={selected?.key === party.key}
                      onSelect={select}
                      readOnly={!canEdit}
                    />
                  ))
                ) : (
                  <p className="panel-empty">
                    {query || rsvpFilter !== "all"
                      ? t("No unseated guest matches.")
                      : t("Everyone who is coming has a seat.")}
                  </p>
                )}
              </div>
              {declinedCount > 0 && (
                <p className="panel-note">
                  {tn(declinedCount, "{n} declined invitation not shown.", "{n} declined invitations not shown.")}
                </p>
              )}
            </aside>

            <div className="seating-main">
              <div className="view-switch no-print" role="radiogroup" aria-label={t("Show tables as")}>
                <button
                  type="button"
                  role="radio"
                  aria-checked={tablesView === "list"}
                  onClick={() => chooseTablesView("list")}
                >
                  <NavIcon name="list" />
                  {t("Table list")}
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={tablesView === "plan"}
                  onClick={() => chooseTablesView("plan")}
                >
                  <NavIcon name="plan" />
                  {t("Room plan")}
                </button>
              </div>
              {tablesView === "plan" ? (
                <RoomPlan
                  tables={tables}
                  guests={guests}
                  parties={parties}
                  canEdit={canEdit}
                  selectedParty={selected}
                  busy={busy}
                  reloadKey={reloadCount}
                  onSeat={(holderId, tableId) => void move(holderId, tableId)}
                  setTables={setTables}
                  onEditTable={(table) => setEditing({ record: table })}
                  onReload={reload}
                />
              ) : (
                <div className="table-grid">
                  {tables.map((table) => {
                    const seatedParties = parties.filter((party) => party.tableId === table.id);
                    const seatedGuests = guests.filter((guest) => guest.table_id === table.id);
                    const taken = seatsFor(seatedGuests);
                    const capacity = Number(table.capacity);
                    const over = taken > capacity;
                    const attending = seatedGuests.filter((guest) => guest.rsvp_status !== "no");
                    const menus = menuCounts(attending);
                    const canPlace = selected && selected.tableId !== table.id;
                    const target = `table-${table.id}`;
                    const open = openTables.has(table.id);
                    return (
                      <article
                        key={table.id}
                        className={`seat-table type-${String(table.table_type)}${open ? " is-open" : ""}${dropTarget === target ? " is-drop-target" : ""}${over ? " is-over" : ""}${taken >= capacity ? " is-full" : ""}`}
                        {...(canEdit ? dropProps(target, table.id) : {})}
                      >
                        <button
                          type="button"
                          className="seat-table-heading"
                          aria-expanded={open}
                          onClick={() => toggleTable(table.id)}
                        >
                          <span>
                            <strong className="seat-table-name">{tableTitle(table)}</strong>
                            <span>
                              {choiceLabel("table_type", table.table_type)}
                              <span className="seat-table-menus">
                                {" "}
                                · {menus.standard} {t("std")} · {menus.vegetarian} {t("veg")}
                                {menus.child + menus.childVegetarian > 0
                                  ? ` · ${menus.child + menus.childVegetarian} ${t("kids")}`
                                  : ""}
                              </span>
                            </span>
                            {typeof table.notes === "string" && table.notes && (
                              <span className="record-note" title={table.notes}>
                                {table.notes}
                              </span>
                            )}
                          </span>
                          <strong
                            className="seat-count"
                            aria-label={t("{taken} of {capacity} seats taken", { taken, capacity })}
                          >
                            {taken}/{capacity}
                          </strong>
                          <span className="chevron" aria-hidden="true" />
                        </button>
                        <TableSeats capacity={capacity} taken={taken} />
                        <div className="party-list">
                          {seatedParties.map((party) => (
                            <PartyChip
                              key={party.key}
                              party={party}
                              selected={selected?.key === party.key}
                              onSelect={select}
                              readOnly={!canEdit}
                            />
                          ))}
                          {seatedParties.length === 0 && <p className="panel-empty">{t("Empty table")}</p>}
                        </div>
                        <footer className="seat-table-footer">
                          <span className="team-menus">
                            <span className="menu-with-icon">
                              <MenuIcon kind="standard" />
                              {menus.standard} {t("standard")}
                            </span>
                            <span className="menu-with-icon">
                              <MenuIcon kind="vegetarian" />
                              {menus.vegetarian} {t("vegetarian")}
                            </span>
                            {menus.child > 0 && (
                              <span className="menu-with-icon">
                                <MenuIcon kind="standard" />
                                {tn(menus.child, "{n} children's standard menu", "{n} children's standard menus")}
                              </span>
                            )}
                            {menus.childVegetarian > 0 && (
                              <span className="menu-with-icon">
                                <MenuIcon kind="vegetarian" />
                                {tn(
                                  menus.childVegetarian,
                                  "{n} children's vegetarian menu",
                                  "{n} children's vegetarian menus",
                                )}
                              </span>
                            )}
                          </span>
                          <span className="seat-table-actions no-print">
                            {canPlace && (
                              <button
                                className="button button-primary seat-here"
                                type="button"
                                disabled={busy || freeSeats(table) < selected.seats}
                                onClick={() => move(selected.holder.id, table.id)}
                              >
                                {freeSeats(table) < selected.seats ? t("No room") : t("Seat here")}
                              </button>
                            )}
                            {canEdit && (
                              <>
                                <button
                                  className="action-button icon-action"
                                  type="button"
                                  title={tablesConfig.phrases.edit}
                                  aria-label={`${t("Edit")}: ${tableTitle(table)}`}
                                  onClick={() => setEditing({ record: table })}
                                >
                                  <NavIcon name="edit" />
                                </button>
                                <button
                                  className="action-button icon-action delete"
                                  type="button"
                                  title={t("Delete")}
                                  aria-label={`${t("Delete")}: ${tableTitle(table)}`}
                                  onClick={() => deleteTable(table)}
                                >
                                  <NavIcon name="trash" />
                                </button>
                              </>
                            )}
                          </span>
                        </footer>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {canEdit && selected && (
            <div
              className={`seat-action-bar no-print${tablesView === "plan" ? " on-plan" : ""}`}
              role="region"
              aria-label={t("Seat the selected guest")}
            >
              <div className="seat-action-who">
                <strong>{selected.members.map((member) => member.name).join(" & ")}</strong>
                <span className="seat-action-plan-hint">{t("Tap a table on the plan to seat them.")}</span>
                <span>
                  {selected.tableId == null
                    ? `${t("Not seated")} · ${tn(selected.seats, "needs {n} seat", "needs {n} seats")}`
                    : t("Now at {table}", {
                        table: tableTitle(
                          tables.find((table) => table.id === selected.tableId) ?? { id: selected.tableId },
                        ),
                      })}
                </span>
              </div>
              <div className="seat-action-controls">
                <label className="visually-hidden" htmlFor="seat-picker">
                  {t("Table")}
                </label>
                <select id="seat-picker" value={pickedTable} onChange={(event) => setPickedTable(event.target.value)}>
                  <option value="">{t("Choose a table…")}</option>
                  {tables
                    .filter((table) => table.id !== selected.tableId)
                    .map((table) => {
                      const free = freeSeats(table);
                      return (
                        <option key={table.id} value={table.id} disabled={free < selected.seats}>
                          {tableTitle(table)} · {free > 0 ? tn(free, "{n} free seat", "{n} free seats") : t("full")}
                        </option>
                      );
                    })}
                </select>
                <button
                  className="button button-primary"
                  type="button"
                  disabled={busy || !pickedTable}
                  onClick={() => move(selected.holder.id, Number(pickedTable))}
                >
                  {t("Seat")}
                </button>
                {selected.tableId != null && (
                  <button
                    className="button button-secondary"
                    type="button"
                    disabled={busy}
                    onClick={() => move(selected.holder.id, null)}
                  >
                    {t("Unseat")}
                  </button>
                )}
                <button
                  className="icon-button"
                  type="button"
                  aria-label={t("Cancel")}
                  onClick={() => setSelected(null)}
                >
                  ×
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {editing && (
        <RecordEditor
          config={tablesConfig}
          record={editing.record}
          records={tables ?? []}
          onClose={() => setEditing(null)}
          onSaved={(message) => {
            setEditing(null);
            showToast(message);
            reload();
          }}
        />
      )}
    </section>
  );
}
