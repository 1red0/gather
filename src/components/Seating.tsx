"use client";

import { useCallback, useEffect, useMemo, useState, type DragEvent } from "react";

import { api, listAll, type ApiRecord } from "@/lib/client/api";
import { humanize, plural } from "@/lib/client/format";
import { enumChoices, isSpecialGuest } from "@/lib/client/resources";

import { useToast } from "./Toast";

/** A guest together with their plus-one: they are always seated together. */
interface Party {
  key: number;
  /** The guest whose table change moves the whole party. */
  holder: ApiRecord;
  members: ApiRecord[];
  tableId: number | null;
  locked: boolean;
  declined: boolean;
}

function buildParties(guests: ApiRecord[]): Party[] {
  const byId = new Map(guests.map((guest) => [guest.id, guest]));
  const seen = new Set<number>();
  const parties: Party[] = [];
  for (const guest of [...guests].sort((a, b) => a.name.localeCompare(b.name))) {
    if (seen.has(guest.id)) continue;
    const partner =
      guest.partner_id != null ? byId.get(guest.partner_id) : guests.find((other) => other.partner_id === guest.id);
    const members = partner && !seen.has(partner.id) ? [guest, partner] : [guest];
    members.forEach((member) => seen.add(member.id));
    // Whoever brought the plus-one holds the pair.
    const holder = partner && partner.partner_id === guest.id && guest.partner_id == null ? partner : guest;
    parties.push({
      key: Math.min(...members.map((member) => member.id)),
      holder,
      members: holder === guest ? members : [...members].reverse(),
      tableId: holder.table_id ?? null,
      locked: members.some((member) => isSpecialGuest(member.guest_type)),
      declined: members.every((member) => member.rsvp_status === "no"),
    });
  }
  return parties;
}

const tableTitle = (table: ApiRecord) => (table.name ? `Table ${table.id} · ${table.name}` : `Table ${table.id}`);
const tableTypeLabel = Object.fromEntries(enumChoices.table_type);

function PartyChip({
  party,
  selected,
  onSelect,
}: {
  party: Party;
  selected: boolean;
  onSelect: (party: Party) => void;
}) {
  const names = party.members.map((member) => member.name).join(" & ");
  const veg = party.members.filter((member) => member.menu_type === "vegetarian").length;
  const pending = party.members.some((member) => member.rsvp_status === "pending");
  return (
    <button
      type="button"
      className={`party-chip${selected ? " is-selected" : ""}${party.locked ? " is-locked" : ""}${party.declined ? " is-declined" : ""}`}
      draggable={!party.locked}
      aria-pressed={selected}
      disabled={party.locked}
      title={party.locked ? "The couple and godparents always sit at the wedding party table" : "Drag to a table, or tap and then choose a table"}
      onDragStart={(event: DragEvent) => {
        event.dataTransfer.setData("text/plain", String(party.holder.id));
        event.dataTransfer.effectAllowed = "move";
      }}
      onClick={() => onSelect(party)}
    >
      <span className="party-name">{names}</span>
      <span className="party-meta">
        {party.members.length > 1 && <span className="tag">2 seats</span>}
        {veg > 0 && <span className="tag tag-veg">{veg > 1 ? `${veg} veg` : "veg"}</span>}
        {pending && <span className="tag tag-pending">awaiting reply</span>}
        {party.declined && <span className="tag">declined</span>}
      </span>
    </button>
  );
}

export function Seating() {
  const showToast = useToast();
  const [tables, setTables] = useState<ApiRecord[] | null>(null);
  const [guests, setGuests] = useState<ApiRecord[]>([]);
  const [selected, setSelected] = useState<Party | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  // Phones show one list at a time.
  const [view, setView] = useState<"guests" | "tables">("guests");
  const [rsvpFilter, setRsvpFilter] = useState<"all" | "yes" | "pending">("all");
  const [openTables, setOpenTables] = useState<Set<number>>(new Set());
  const [pickedTable, setPickedTable] = useState("");
  const [busy, setBusy] = useState(false);
  const [reloadCount, setReloadCount] = useState(0);
  const reload = useCallback(() => setReloadCount((count) => count + 1), []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([listAll("/api/v1/tables"), listAll("/api/v1/guests")])
      .then(([loadedTables, loadedGuests]) => {
        if (cancelled) return;
        setTables(loadedTables.sort((a, b) => a.id - b.id));
        setGuests(loadedGuests);
      })
      .catch((error) => !cancelled && showToast((error as Error).message || "Could not load the seating plan.", true));
    return () => {
      cancelled = true;
    };
  }, [reloadCount, showToast]);

  const parties = useMemo(() => buildParties(guests), [guests]);
  const query = search.trim().toLowerCase();
  const matches = (party: Party) => !query || party.members.some((member) => member.name.toLowerCase().includes(query));
  const matchesRsvp = (party: Party) =>
    rsvpFilter === "all" || party.members.some((member) => member.rsvp_status === rsvpFilter);
  const unseatedAll = parties.filter((party) => party.tableId == null && !party.declined);
  const unseated = unseatedAll.filter((party) => matches(party) && matchesRsvp(party));
  const unseatedCount = unseatedAll.reduce((sum, party) => sum + party.members.length, 0);
  const freeSeats = (table: ApiRecord) => Number(table.capacity) - guests.filter((guest) => guest.table_id === table.id).length;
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
      const free = table ? Number(table.capacity) - guests.filter((guest) => guest.table_id === tableId).length : 0;
      if (free < party.members.length) {
        showToast(`${table ? tableTitle(table) : "That table"} has ${plural(Math.max(0, free), "free seat")}; this needs ${party.members.length}.`, true);
        return;
      }
    }
    setBusy(true);
    try {
      await api(`/api/v1/guests/${holderId}`, { method: "PATCH", body: { table_id: tableId } });
      const table = tables?.find((item) => item.id === tableId);
      showToast(table ? `${party.members.map((m) => m.name).join(" & ")} → ${tableTitle(table)}` : `${party.members[0].name} is no longer seated.`);
      setSelected(null);
      setPickedTable("");
      reload();
    } catch (error) {
      showToast((error as Error).message || "Could not move the guest.", true);
    } finally {
      setBusy(false);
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
      if (holderId) move(holderId, tableId);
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
          <p className="eyebrow">A PLACE FOR EVERYONE</p>
          <h1 id="seating-title">Seating plan</h1>
          <p className="page-description">Drag guests onto tables, or tap a guest and choose a table. Plus-ones always move together.</p>
        </div>
        <div className="heading-actions no-print">
          <a className="button button-secondary" href="/api/v1/export/seating" download>Download CSV</a>
          <button className="button button-primary" type="button" onClick={() => window.print()}>Print</button>
        </div>
      </div>

      {tables === null ? (
        <div className="loading-state">Gathering the details...</div>
      ) : tables.length === 0 ? (
        <div className="empty-state list-frame">
          <h2>No tables yet</h2>
          <p>Add tables first, then seat your guests here.</p>
          <a className="button button-secondary" href="/tables">Add tables</a>
        </div>
      ) : (
        <>
        <div className="seating-tabs no-print" role="tablist" aria-label="Show">
          <button type="button" role="tab" aria-selected={view === "guests"} onClick={() => setView("guests")}>
            Not seated <span>{unseatedCount}</span>
          </button>
          <button type="button" role="tab" aria-selected={view === "tables"} onClick={() => setView("tables")}>
            Tables <span>{tables.length}</span>
          </button>
        </div>
        <div className={`seating-layout show-${view}${selected ? " has-selection" : ""}`}>
          <aside
            className={`unseated-panel no-print${dropTarget === "unseated" ? " is-drop-target" : ""}`}
            aria-label="Guests without a table"
            {...dropProps("unseated", null)}
          >
            <div className="unseated-heading">
              <h2>Not seated</h2>
              <span className="count-pill">{unseatedCount}</span>
            </div>
            <div className="filter-chips" role="radiogroup" aria-label="Filter by RSVP">
              {([["all", "All"], ["yes", "Coming"], ["pending", "Awaiting reply"]] as const).map(([value, label]) => (
                <button key={value} type="button" role="radio" aria-checked={rsvpFilter === value} onClick={() => setRsvpFilter(value)}>
                  {label}
                </button>
              ))}
            </div>
            <label className="search-box">
              <span className="search-icon" aria-hidden="true" />
              <span className="visually-hidden">Find a guest</span>
              <input type="search" placeholder="Find a guest..." value={search} onChange={(event) => setSearch(event.target.value)} />
            </label>
            <div className="party-list">
              {unseated.length ? (
                unseated.map((party) => <PartyChip key={party.key} party={party} selected={selected?.key === party.key} onSelect={select} />)
              ) : (
                <p className="panel-empty">{query || rsvpFilter !== "all" ? "No unseated guest matches." : "Everyone who is coming has a seat."}</p>
              )}
            </div>
            {declinedCount > 0 && <p className="panel-note">{plural(declinedCount, "declined invitation")} not shown.</p>}
          </aside>

          <div className="table-grid">
            {tables.map((table) => {
              const seatedParties = parties.filter((party) => party.tableId === table.id);
              const seated = guests.filter((guest) => guest.table_id === table.id);
              const capacity = Number(table.capacity);
              const over = seated.length > capacity;
              const attending = seated.filter((guest) => guest.rsvp_status !== "no");
              const veg = attending.filter((guest) => guest.menu_type === "vegetarian").length;
              const canPlace = selected && selected.tableId !== table.id;
              const target = `table-${table.id}`;
              const open = openTables.has(table.id);
              return (
                <article
                  key={table.id}
                  className={`seat-table${open ? " is-open" : ""}${dropTarget === target ? " is-drop-target" : ""}${over ? " is-over" : ""}${seated.length >= capacity ? " is-full" : ""}`}
                  {...dropProps(target, table.id)}
                >
                  <button type="button" className="seat-table-heading" aria-expanded={open} onClick={() => toggleTable(table.id)}>
                    <span>
                      <strong className="seat-table-name">{tableTitle(table)}</strong>
                      <span>
                        {tableTypeLabel[table.table_type] ?? humanize(table.table_type)}
                        <span className="seat-table-menus"> · {attending.length - veg} std · {veg} veg</span>
                      </span>
                    </span>
                    <strong className="seat-count" aria-label={`${seated.length} of ${capacity} seats taken`}>
                      {seated.length}/{capacity}
                    </strong>
                    <span className="chevron" aria-hidden="true" />
                  </button>
                  <div className="seat-dots" aria-hidden="true">
                    {Array.from({ length: Math.max(capacity, seated.length) }, (_, index) => (
                      <span key={index} className={index < seated.length ? (index >= capacity ? "is-over" : "is-taken") : undefined} />
                    ))}
                  </div>
                  <div className="party-list">
                    {seatedParties.map((party) => (
                      <PartyChip key={party.key} party={party} selected={selected?.key === party.key} onSelect={select} />
                    ))}
                    {seatedParties.length === 0 && <p className="panel-empty">Empty table</p>}
                  </div>
                  <footer className="seat-table-footer">
                    <span>
                      {attending.length - veg} standard · {veg} vegetarian
                    </span>
                    {canPlace && (
                      <button className="button button-primary seat-here no-print" type="button" disabled={busy} onClick={() => move(selected.holder.id, table.id)}>
                        Seat here
                      </button>
                    )}
                  </footer>
                </article>
              );
            })}
          </div>
        </div>

        {selected && (
          <div className="seat-action-bar no-print" role="region" aria-label="Seat the selected guest">
            <div className="seat-action-who">
              <strong>{selected.members.map((member) => member.name).join(" & ")}</strong>
              <span>
                {selected.tableId == null
                  ? `Not seated · needs ${plural(selected.members.length, "seat")}`
                  : `Now at ${tableTitle(tables.find((table) => table.id === selected.tableId) ?? { id: selected.tableId })}`}
              </span>
            </div>
            <div className="seat-action-controls">
              <label className="visually-hidden" htmlFor="seat-picker">Table</label>
              <select id="seat-picker" value={pickedTable} onChange={(event) => setPickedTable(event.target.value)}>
                <option value="">Choose a table…</option>
                {tables
                  .filter((table) => table.id !== selected.tableId)
                  .map((table) => {
                    const free = freeSeats(table);
                    return (
                      <option key={table.id} value={table.id} disabled={free < selected.members.length}>
                        {tableTitle(table)} · {free > 0 ? `${free} free` : "full"}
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
                Seat
              </button>
              {selected.tableId != null && (
                <button className="button button-secondary" type="button" disabled={busy} onClick={() => move(selected.holder.id, null)}>
                  Unseat
                </button>
              )}
              <button className="icon-button" type="button" aria-label="Cancel" onClick={() => setSelected(null)}>
                ×
              </button>
            </div>
          </div>
        )}
        </>
      )}
    </section>
  );
}
