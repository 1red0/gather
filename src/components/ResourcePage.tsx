"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { api, listAll, type ApiRecord } from "@/lib/client/api";
import { capitalize, humanize } from "@/lib/client/format";
import { enumChoices, isSpecialGuest, resources, type ResourceKey } from "@/lib/client/resources";

import { usePlanner } from "./PlannerContext";
import { RecordEditor } from "./RecordEditor";
import { useToast } from "./Toast";

const BADGE_FIELDS = new Set(["guest_type", "table_type", "decoration_type", "attire_type", "type"]);

function Muted({ children = "Not set" }: { children?: string }) {
  return <span className="cell-muted">{children}</span>;
}

function Cell({ record, field }: { record: ApiRecord; field: string }) {
  const { formatMoney } = usePlanner();
  const value = record[field];
  if (value === null || value === undefined || value === "") return <Muted />;
  if (field === "price" || field.startsWith("price_")) return <>{formatMoney(Number(value))}</>;
  if (field === "guest_side" && value === "none") return <span className="type-badge type-none">No side</span>;
  if (BADGE_FIELDS.has(field)) return <span className={`type-badge type-${value}`}>{humanize(value)}</span>;
  return <>{humanize(value)}</>;
}

function VenueCell({ venue, field }: { venue: ApiRecord; field: string }) {
  const { formatMoney } = usePlanner();
  const money = (value: unknown) => (value == null ? <em>Not set</em> : formatMoney(Number(value)));
  switch (field) {
    case "venue_summary":
      return (
        <div className="venue-main-cell">
          <strong>{venue.name}</strong>
          <span>{venue.address || "Address not set"}</span>
        </div>
      );
    case "capacity":
      return venue.capacity == null ? <Muted /> : <>{venue.capacity} guests</>;
    case "menu_pricing":
      return (
        <div className="venue-detail-list">
          <span><small>Standard</small>{money(venue.price_menu_standard)}</span>
          <span><small>Vegetarian</small>{money(venue.price_menu_vegetarian)}</span>
        </div>
      );
    case "drinks_pricing": {
      const estimate = venue.drinks_price_mode === "average_per_person";
      return (
        <div className="venue-detail-list">
          <strong>{money(venue.price_drinks)}</strong>
          <span className={`venue-mode-badge${estimate ? " is-estimate" : ""}`}>
            {estimate ? "Estimated average" : "Fixed open bar"} · per person
          </span>
        </div>
      );
    }
    case "contact_summary": {
      const contacts = [venue.contact_email, venue.contact_phone, venue.contact_website].filter(Boolean);
      return contacts.length ? (
        <div className="venue-contact-list">{contacts.map((contact) => <span key={contact}>{contact}</span>)}</div>
      ) : (
        <Muted>No contact details</Muted>
      );
    }
    default:
      return <Cell record={venue} field={field} />;
  }
}

function RsvpSelector({ guest, disabled, onChange }: { guest: ApiRecord; disabled: boolean; onChange: (status: string) => void }) {
  if (isSpecialGuest(guest.guest_type)) {
    const role = guest.guest_type === "godparent" ? "Godparent" : humanize(guest.guest_type);
    return <span className="status-pill" aria-label={`${role} RSVP is always yes`}>Yes</span>;
  }
  return (
    <label className="rsvp-cell">
      <span className="visually-hidden">RSVP for {guest.name}</span>
      <select
        className={`rsvp-select rsvp-${guest.rsvp_status}`}
        value={guest.rsvp_status}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        aria-label={`RSVP for ${guest.name}`}
      >
        {enumChoices.rsvp_status.map(([value, label]) => (
          <option key={value} value={value}>{label}</option>
        ))}
      </select>
    </label>
  );
}

export function ResourcePage({ resourceKey }: { resourceKey: ResourceKey }) {
  const config = resources[resourceKey];
  const showToast = useToast();
  const [records, setRecords] = useState<ApiRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [tableFilter, setTableFilter] = useState("");
  const [editing, setEditing] = useState<{ record: ApiRecord | null } | null>(null);
  const [savingRsvp, setSavingRsvp] = useState<number | null>(null);

  const [reloadCount, setReloadCount] = useState(0);
  const reload = useCallback(() => setReloadCount((count) => count + 1), []);

  useEffect(() => {
    let cancelled = false;
    listAll(config.endpoint)
      .then((loaded) => !cancelled && setRecords(loaded))
      .catch((error) => {
        if (cancelled) return;
        setRecords([]);
        showToast((error as Error).message || "Could not load this list.", true);
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [config.endpoint, reloadCount, showToast]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return records.filter((record) => {
      const matchesQuery = !query || JSON.stringify(record).toLowerCase().includes(query);
      const matchesCategory = !category || !config.filter || record[config.filter] === category;
      const matchesTable =
        !tableFilter || (tableFilter === "unassigned" ? record.table_id == null : String(record.table_id) === tableFilter);
      return matchesQuery && matchesCategory && matchesTable;
    });
  }, [records, search, category, tableFilter, config.filter]);

  const tableIds = useMemo(
    () =>
      [...new Set(records.map((guest) => guest.table_id).filter((id) => id != null))].sort((a, b) => Number(a) - Number(b)),
    [records],
  );
  const hasUnassigned = records.some((guest) => guest.table_id == null);

  async function updateRsvp(guest: ApiRecord, status: string) {
    setSavingRsvp(guest.id);
    try {
      await api(`/api/v1/guests/${guest.id}/rsvp`, { method: "PATCH", body: { status } });
      showToast("RSVP updated for the guest and their plus-one.");
    } catch (error) {
      showToast((error as Error).message || "Could not update RSVP.", true);
    } finally {
      setSavingRsvp(null);
      reload();
    }
  }

  async function deleteRecord(id: number) {
    if (!window.confirm(`Delete this ${config.singular}? This cannot be undone.`)) return;
    try {
      await api(`${config.endpoint}/${id}`, { method: "DELETE" });
      showToast(`${capitalize(config.singular)} deleted.`);
      reload();
    } catch (error) {
      showToast((error as Error).message || "Could not delete this item.", true);
    }
  }

  const isVenues = resourceKey === "venues";
  const isEmpty = !loading && filtered.length === 0;

  return (
    <section className="page-content" aria-labelledby="page-title">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{config.eyebrow}</p>
          <h1 id="page-title">{config.title}</h1>
          <p className="page-description">{config.description}</p>
        </div>
        <button className="button button-primary" id="add-button" type="button" onClick={() => setEditing({ record: null })}>
          <span aria-hidden="true">+</span> Add {config.singular}
        </button>
      </div>

      <div className="toolbar">
        <label className="search-box">
          <span className="search-icon" aria-hidden="true" />
          <span className="visually-hidden">Search this list</span>
          <input type="search" placeholder="Search this list..." autoComplete="off" value={search} onChange={(event) => setSearch(event.target.value)} />
        </label>
        {config.filterOptions && (
          <label className="filter-control">
            <span className="visually-hidden">Filter list</span>
            <select value={category} onChange={(event) => setCategory(event.target.value)}>
              <option value="">All {config.filterLabel?.toLowerCase()}s</option>
              {config.filterOptions.map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </label>
        )}
        {resourceKey === "guests" && (
          <label className="filter-control">
            <span className="visually-hidden">Filter guests by table</span>
            <select value={tableFilter} onChange={(event) => setTableFilter(event.target.value)}>
              <option value="">All tables</option>
              {tableIds.map((id) => (
                <option key={id} value={String(id)}>Table {id}</option>
              ))}
              {hasUnassigned && <option value="unassigned">Unassigned</option>}
            </select>
          </label>
        )}
        <span className="record-count" aria-live="polite">
          {filtered.length} {filtered.length === 1 ? "record" : "records"}
        </span>
      </div>

      <div className="list-frame">
        {loading && <div className="loading-state">Gathering the details...</div>}
        {!loading && !isEmpty && (
          <div className="table-scroll">
            <table className={`records-table${isVenues ? " venue-table" : ""}`}>
              <thead>
                <tr>
                  {config.columns.map(([, label]) => (
                    <th key={label} scope="col">{label}</th>
                  ))}
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((record) => (
                  <tr key={record.id}>
                    {config.columns.map(([field]) => (
                      <td key={field} className={isVenues ? "venue-cell" : undefined}>
                        {field === "rsvp_status" ? (
                          <RsvpSelector guest={record} disabled={savingRsvp === record.id} onChange={(status) => updateRsvp(record, status)} />
                        ) : isVenues ? (
                          <VenueCell venue={record} field={field} />
                        ) : (
                          <Cell record={record} field={field} />
                        )}
                      </td>
                    ))}
                    <td>
                      <div className="row-actions">
                        <button className="action-button" type="button" onClick={() => setEditing({ record })}>Edit</button>
                        <button className="action-button delete" type="button" onClick={() => deleteRecord(record.id)}>Delete</button>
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
            <span className="empty-mark" aria-hidden="true">+</span>
            <h2>{records.length === 0 ? `No ${config.title.toLowerCase()} yet` : "No matches found"}</h2>
            <p>
              {records.length === 0
                ? `Add your first ${config.singular} to get things moving.`
                : "Try another search or clear the category filter."}
            </p>
            {records.length === 0 && (
              <button className="button button-secondary" type="button" onClick={() => setEditing({ record: null })}>
                Add the first one
              </button>
            )}
          </div>
        )}
      </div>
      <p className="page-footnote">Changes are saved to your wedding planner.</p>

      {editing && (
        <RecordEditor
          config={config}
          record={editing.record}
          records={records}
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
