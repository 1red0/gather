"use client";

import type { Guest, PaidRecord, PlannerData, ShownGuest, Task, Venue, VenueChoice } from "@/lib/domain/records";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { api, listAll, type ApiRecord } from "@/lib/client/api";
import {
  drinksDifference,
  drinksPrice,
  pageData,
  paymentLinesFor,
  type PaymentLine,
  type VenueParty,
} from "@/lib/client/expenses";
import { CLIPBOARD_WAIT_MS, copyNow, settleWithin, startClipboardWrite } from "@/lib/client/clipboard";
import {
  activeFilterCount,
  applyFilters,
  LIST_FILTERS,
  rsvpLinkState,
  type FilterState,
  type ListFilter,
} from "@/lib/client/filters";
import { daysUntil, dueLabel, formatDate, formatDateTime, humanize } from "@/lib/client/format";
import { describeChildMenus, tableNumber } from "@/lib/client/seating";
import {
  choiceLabel,
  choices,
  findPartner,
  isSpecialGuest,
  paidTableOf,
  partnerLabel,
  resource,
  weddingPartyFirst,
  type ResourceKey,
} from "@/lib/client/resources";
import { recordMatches } from "@/lib/client/list-search";
import { sortItems } from "@/lib/client/sort";
import { pageOf } from "@/lib/client/pages";
import { recordInRon, usesEur } from "@/lib/client/item-money";
import {
  compareVenues,
  markOptions,
  pickedVenues,
  type EventVenues,
  type VenueOption,
} from "@/lib/client/venue-choice";
import { findDeleteEntry, undoChange } from "@/lib/client/undo";
import { FALLBACK_RATE } from "@/lib/domain/currency";
import { t, tn, tServer } from "@/lib/i18n";

import { FilesBadge } from "./Attachments";
import { EmptyArt } from "./Look";
import { usePlanner } from "./PlannerContext";
import { PlaceIcon } from "./EventInfo";
import { DownloadCsvLink } from "./DownloadCsvLink";
import { ExportGuestListPdfButton } from "./ExportGuestListPdfButton";
import { ATTIRE_ICON, BadgeIcon, DECOR_ICON, GUEST_ICON, NavIcon, OTHER_EXPENSE_ICON, SERVICE_ICON } from "./Icons";
import { ListPages } from "./ListPages";
import { MenuIcon } from "./MenuIcon";
import { RecordEditor } from "./RecordEditor";
import { RsvpLinkDialog } from "./RsvpLinkDialog";
import { SearchBox } from "./SearchBox";
import { ConfirmDialog } from "./SmallDialog";
import { PhoneSort, SortHeader, useSort } from "./Sortable";
import { useToast } from "./Toast";
import { useAttachments } from "./useAttachments";
import { Loading } from "./Loading";
import { PageTitle } from "./PageTitle";

const BADGE_FIELDS = new Set([
  "guest_type",
  "table_type",
  "decoration_type",
  "attire_type",
  "type",
  "category",
  "attire_category",
]);
/** Fields holding fixed values (e.g. "guest_side": "bride"), shown as words; free text is shown as typed. */
const ENUM_FIELDS = {
  guest_side: "guest_side",
  menu_type: "menu_type",
  rsvp_status: "rsvp_status",
  drinks_price_mode: "drinks_price_mode",
  guest_type: "guest_type",
  table_type: "table_type",
  decoration_type: "decoration_type",
  attire_type: "attire_type",
  category: "other_expense_category",
  attire_category: "attire_category",
} as const;

/** Label of a fixed value; the generic "type" column belongs to entertainment or photo + video. */
function enumLabel(field: string, value: unknown): string | null {
  if (field === "type") {
    const label = choiceLabel("photo_video_type", value);
    return label !== String(value) ? label : choiceLabel("entertainment_type", value);
  }
  return field in ENUM_FIELDS ? choiceLabel(ENUM_FIELDS[field as keyof typeof ENUM_FIELDS], value) : null;
}
/** Guests shown at a time; the other lists are short and show everything. */
const GUESTS_PER_PAGE = 25;
/** Columns that render something meaningful even without a value. */
const ALWAYS_SHOWN = new Set(["payment_status", "due_date", "done", "rsvp_status", "ceremonies", "team_menus"]);

/** A vendor's team menus: "2 standard · 1 vegetarian", with the menu icons. */
function TeamMenusCell({ record }: { record: ApiRecord }) {
  const standard = Number(record.team_menus_standard ?? 0);
  const vegetarian = Number(record.team_menus_vegetarian ?? 0);
  if (standard + vegetarian === 0) return <Muted>{t("None")}</Muted>;
  return (
    <span className="team-menus">
      {standard > 0 && (
        <span className="menu-with-icon">
          <MenuIcon kind="standard" />
          {t("{n} standard", { n: standard })}
        </span>
      )}
      {vegetarian > 0 && (
        <span className="menu-with-icon">
          <MenuIcon kind="vegetarian" />
          {t("{n} vegetarian", { n: vegetarian })}
        </span>
      )}
    </span>
  );
}

/** One ceremony, with the guest's own answer: ✓ coming, ✕ not coming, nothing while unanswered. */
function CeremonyBadge({ kind, label, answer }: { kind: "church" | "city_hall"; label: string; answer: unknown }) {
  const title = answer === "yes" ? t("Confirmed") : answer === "no" ? t("Not coming") : t("Awaiting reply");
  return (
    <span className={`type-badge type-${kind}${answer === "no" ? " is-declined" : ""}`} title={`${label}: ${title}`}>
      <PlaceIcon kind={kind} bare />
      {label}
      {answer === "yes" ? " ✓" : answer === "no" ? " ✕" : ""}
    </span>
  );
}

/** Church and City Hall badges; everyone comes to the restaurant, so it isn't shown. */
function CeremoniesCell({ guest }: { guest: Guest }) {
  if (!guest.attends_church && !guest.attends_city_hall) return <Muted>{t("Restaurant only")}</Muted>;
  return (
    <span className="ceremony-badges">
      {guest.attends_city_hall && (
        <CeremonyBadge kind="city_hall" label={t("City Hall")} answer={guest.city_hall_answer} />
      )}
      {guest.attends_church && <CeremonyBadge kind="church" label={t("Church")} answer={guest.church_answer} />}
    </span>
  );
}

/** Children coming, and whether this plus-one was named on their guest's RSVP link. */
function GuestExtras({ guest }: { guest: Guest }) {
  const children = guest.children_count ?? 0;
  const tags: Array<[string, string]> = [];
  if (children > 0)
    tags.push(["tag-children", `${tn(children, "+{n} child", "+{n} children")} · ${describeChildMenus(guest)}`]);
  if (guest.added_by_rsvp) tags.push(["", t("Named on the RSVP link")]);
  if (!tags.length) return null;
  return (
    <span className="guest-extras">
      {tags.map(([className, label]) => (
        <span key={label} className={`tag ${className}`.trim()}>
          {label}
        </span>
      ))}
    </span>
  );
}

/** A saved link, opened in a new tab; nothing for an address that isn't a web page's. */
function WebLink({ url, className, children }: { url: unknown; className: string; children: string }) {
  if (typeof url !== "string" || !/^https?:\/\//i.test(url)) return null;
  return (
    <a className={className} href={url} target="_blank" rel="noopener noreferrer">
      {children} ↗
    </a>
  );
}

/** The record's private notes, under its first column (tasks show them in their own column). */
function NoteLine({ notes }: { notes: unknown }) {
  if (typeof notes !== "string" || !notes) return null;
  return (
    <span className="record-note" title={notes}>
      <span className="visually-hidden">{t("Private notes")}: </span>
      {notes}
    </span>
  );
}

/** The message a guest left with their RSVP answer, for the couple to read. */
function GuestMessage({ message }: { message: unknown }) {
  if (typeof message !== "string" || !message) return null;
  return (
    <span className="guest-message" title={message}>
      <span className="visually-hidden">{t("Their message")}: </span>
      <span aria-hidden="true">“</span>
      {message}
      <span aria-hidden="true">”</span>
    </span>
  );
}

function Muted({ children }: { children?: string }) {
  return <span className="cell-muted">{children ?? t("Not set")}</span>;
}

/** Paid in full, or what was paid and what is left to pay, with the due date. */
function PaymentCell({ line, option }: { line?: PaymentLine; option?: VenueOption }) {
  const { formatMoney } = usePlanner();
  // Not the venue picked for its type: nothing is owed to it, so say what it would cost.
  if (option && !option.counted) {
    return (
      <span className="pay-cell">
        <span className="pay-badge">{t("Not picked")}</span>
        {option.cost !== null && (
          <small className="pay-left">{t("Would cost {amount}", { amount: formatMoney(option.cost) })}</small>
        )}
        {line && <small className="pay-left">{t("{amount} paid", { amount: formatMoney(line.paid) })}</small>}
      </span>
    );
  }
  if (!line) return <Muted />;
  if (line.status === "paid") return <span className="pay-badge is-paid">{t("Paid")}</span>;
  const partial = line.status === "partial";
  const due = line.due_date ? (
    <small className={daysUntil(line.due_date) < 0 ? "is-overdue" : undefined}>{dueLabel(line.due_date)}</small>
  ) : null;
  return (
    <span className="pay-cell">
      <span className={`pay-badge${partial ? " is-partial" : ""}`}>
        {partial ? t("{amount} paid", { amount: formatMoney(line.paid) }) : t("Not paid")}
      </span>
      {line.remaining != null && line.remaining > 0 && (
        <small className="pay-left">{t("Left to pay: {amount}", { amount: formatMoney(line.remaining) })}</small>
      )}
      {due}
    </span>
  );
}

function DueCell({ record }: { record: Pick<Task, "due_date"> & Partial<Task> }) {
  if (!record.due_date) return <Muted>{t("No date")}</Muted>;
  const overdue = !record.done && daysUntil(record.due_date) < 0;
  return (
    <span className="due-cell">
      {formatDate(record.due_date)}
      {!record.done && <small className={overdue ? "is-overdue" : undefined}>{dueLabel(record.due_date)}</small>}
    </span>
  );
}

function Cell({ record, field }: { record: ApiRecord; field: string }) {
  const { formatMoney } = usePlanner();
  const value = record[field];
  if (field === "ceremonies") return <CeremoniesCell guest={record as Guest} />;
  if (field === "team_menus") return <TeamMenusCell record={record} />;
  if (field === "due_date") return <DueCell record={record as Task} />;
  if (value === null || value === undefined || value === "") return <Muted />;
  if (field === "table_id") return <>{t("Table {id}", { id: Number(record.table_number ?? value) })}</>;
  if (field === "notes" || field === "description") return <span className="cell-wrap">{String(value)}</span>;
  if (field === "price" || field.startsWith("price_")) return <>{formatMoney(Number(value))}</>;
  if (field === "guest_side" && value === "none") return <span className="type-badge type-none">{t("No side")}</span>;
  if (BADGE_FIELDS.has(field)) {
    const label = enumLabel(field, value) ?? humanize(value);
    const icons: Record<string, Record<string, string>> = {
      category: OTHER_EXPENSE_ICON,
      attire_category: ATTIRE_ICON,
      decoration_type: DECOR_ICON,
      guest_type: GUEST_ICON,
      type: SERVICE_ICON,
    };
    const icon = icons[field]?.[String(value)];
    return (
      <span className={`type-badge type-${String(value)}`}>
        {icon && <BadgeIcon name={icon} />}
        {label}
      </span>
    );
  }
  if (field === "menu_type" && (value === "standard" || value === "vegetarian")) {
    return (
      <span className="menu-with-icon">
        <MenuIcon kind={value} />
        {enumLabel(field, value)}
      </span>
    );
  }
  if (field in ENUM_FIELDS) return <>{enumLabel(field, value)}</>;
  return <>{String(value)}</>;
}

function VenueCell({
  venue,
  field,
  confirmedGuests,
  badge,
}: {
  venue: VenueChoice;
  field: string;
  confirmedGuests: number;
  badge?: ReactNode;
}) {
  const { formatMoney } = usePlanner();
  const money = (value: unknown) => (value == null ? <em>{t("Not set")}</em> : formatMoney(Number(value)));
  // Church and City Hall: their fees, never menus or drinks.
  if (field === "venue_pricing" && (venue.venue_type ?? "restaurant") !== "restaurant") {
    const fees = Array.isArray(venue.fees) ? (venue.fees as Array<{ name: string; amount: number }>) : [];
    return fees.length ? (
      <div className="venue-detail-list">
        {fees.map((fee, index) => (
          <span key={index}>
            <small>{fee.name}</small>
            {formatMoney(fee.amount)}
          </span>
        ))}
      </div>
    ) : (
      <Muted>{t("No fees")}</Muted>
    );
  }
  switch (field) {
    case "venue_summary":
      return (
        <div className="venue-main-cell">
          <PlaceIcon kind={venue.venue_type ?? "restaurant"} />
          <div>
            <strong>{venue.name}</strong>
            <span className={`type-badge venue-type-badge type-${venue.venue_type ?? "restaurant"}`}>
              {choiceLabel("venue_type", venue.venue_type ?? "restaurant")}
            </span>
            <span>{venue.address || t("Address not set")}</span>
            <WebLink className="venue-map-link" url={venue.map_url}>
              {t("Open in maps")}
            </WebLink>
            {badge}
          </div>
        </div>
      );
    case "capacity":
      return venue.capacity == null ? <Muted /> : <>{tn(venue.capacity, "{n} guest", "{n} guests")}</>;
    case "venue_pricing": {
      const drinks = drinksPrice(venue, confirmedGuests);
      const estimate = drinks.estimated;
      return (
        <div className="venue-detail-list">
          <span>
            <small>{t("Standard")}</small>
            {money(venue.price_menu_standard)}
          </span>
          <span>
            <small>{t("Vegetarian")}</small>
            {venue.price_menu_vegetarian == null && venue.price_menu_standard != null ? (
              <em>{t("Same as standard")}</em>
            ) : (
              money(venue.price_menu_vegetarian)
            )}
          </span>
          {venue.price_menu_child != null && (
            <span>
              <small>{t("Children")}</small>
              {money(venue.price_menu_child)}
            </span>
          )}
          {venue.price_menu_child_vegetarian != null && (
            <span>
              <small>{t("Children · vegetarian")}</small>
              {money(venue.price_menu_child_vegetarian)}
            </span>
          )}
          {venue.price_menu_vendor != null && (
            <span>
              <small>{t("Vendor teams")}</small>
              {money(venue.price_menu_vendor)}
            </span>
          )}
          <span>
            <small>{t("Drinks")}</small>
            {money(venue.price_drinks)}
          </span>
          <span className={`venue-mode-badge${estimate ? " is-estimate" : ""}`}>
            {estimate ? t("Estimated average") : t("Fixed open bar")} · {t("per person")}
          </span>
          {drinks.final != null && (
            <span>
              <small>{t("Drinks, final price")}</small>
              {formatMoney(drinks.final)}
            </span>
          )}
          {drinks.realPerPerson != null && (
            <span>
              <small>{t("Drinks, real price per person")}</small>
              {formatMoney(drinks.realPerPerson)}
              <em className="venue-drinks-difference">{drinksDifference(drinks, formatMoney)}</em>
            </span>
          )}
        </div>
      );
    }
    case "contact_summary": {
      const contacts = (
        [
          ["mail", venue.contact_email],
          ["phone", venue.contact_phone],
          ["web", venue.contact_website],
        ] as const
      ).filter(([, contact]) => contact);
      return contacts.length ? (
        <div className="venue-contact-list">
          {contacts.map(([icon, contact]) => (
            <span key={icon}>
              <NavIcon name={icon} />
              {contact}
            </span>
          ))}
        </div>
      ) : (
        <Muted>{t("No contact details")}</Muted>
      );
    }
    default:
      return <Cell record={venue} field={field} />;
  }
}

function RsvpSelector({
  guest,
  disabled,
  readOnly,
  onChange,
}: {
  guest: Guest;
  disabled: boolean;
  readOnly: boolean;
  onChange: (status: string) => void;
}) {
  if (readOnly && !isSpecialGuest(guest.guest_type)) {
    return (
      <span className={`rsvp-select rsvp-${guest.rsvp_status} is-static`}>
        {choiceLabel("rsvp_status", guest.rsvp_status)}
      </span>
    );
  }
  if (isSpecialGuest(guest.guest_type)) {
    return (
      <span
        className="status-pill"
        aria-label={t("{role}: RSVP is always yes", { role: choiceLabel("guest_type", guest.guest_type) })}
      >
        {t("Yes")}
      </span>
    );
  }
  return (
    <label className="rsvp-cell">
      <span className="visually-hidden">{t("RSVP for {name}", { name: guest.name })}</span>
      <select
        className={`rsvp-select rsvp-${guest.rsvp_status}`}
        value={guest.rsvp_status}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        aria-label={t("RSVP for {name}", { name: guest.name })}
      >
        {choices("rsvp_status").map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
    </label>
  );
}

/** What a column is sorted by: the words or number it shows, not the stored code. */
export function sortValue(record: ApiRecord, field: string): unknown {
  const number = (value: unknown) => (value == null || value === "" ? null : Number(value));
  switch (field) {
    case "venue_summary":
      return record.name;
    case "table_id":
      return number(record.table_number ?? record.table_id);
    case "venue_pricing":
      return Array.isArray(record.fees) && record.fees.length
        ? record.fees.reduce((sum: number, fee: { amount: number }) => sum + fee.amount, 0)
        : number(record.price_menu_standard);
    case "contact_summary":
      return record.contact_email || record.contact_phone || record.contact_website;
    case "payment_status":
      return Number(record.amount_paid ?? 0);
    case "ceremonies":
      return Number(Boolean(record.attends_church)) + Number(Boolean(record.attends_city_hall));
    case "team_menus":
      return Number(record.team_menus_standard ?? 0) + Number(record.team_menus_vegetarian ?? 0);
    case "done":
      return Boolean(record.done);
    case "id":
    case "capacity":
    case "available_seats":
    case "quantity":
      return number(record[field]);
  }
  if (field === "price" || field.startsWith("price_")) return number(record[field]);
  const label = record[field] == null || record[field] === "" ? null : enumLabel(field, record[field]);
  return label ?? record[field];
}

export function ResourcePage({ resourceKey }: { resourceKey: ResourceKey }) {
  const { canEdit, currency, exchangeRate } = usePlanner();
  const config = resource(resourceKey);
  const showToast = useToast();
  const rate = exchangeRate?.rate ?? FALLBACK_RATE.rate;
  const hasPayments = config.fields.some((field) => field.name === "payments");
  const table = paidTableOf(resourceKey);
  const { files, reload: reloadFiles } = useAttachments(table !== null);
  const [records, setRecords] = useState<ApiRecord[]>([]);
  /** What a restaurant's bill depends on, loaded for the venues page only. */
  const [party, setParty] = useState<VenueParty>();
  const confirmedGuests = useMemo(
    () => (party?.guests ?? []).filter((guest) => guest.rsvp_status === "yes").length,
    [party],
  );
  const [fetching, setLoading] = useState(true);
  // Amounts in EUR wait for today's rate instead of showing at a wrong one first.
  const loading = fetching || (hasPayments && !exchangeRate && usesEur(records as PaidRecord[]));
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
  const [reloadCount, setReloadCount] = useState(0);
  const reload = useCallback(() => setReloadCount((count) => count + 1), []);

  useEffect(() => {
    let cancelled = false;
    // Guests show their table by its number, which the tables list holds;
    // a restaurant's bill depends on who comes and on the vendor teams it feeds.
    Promise.all([
      listAll(resourceKey),
      resourceKey === "guests" ? listAll("tables") : Promise.resolve([]),
      resourceKey === "venues"
        ? Promise.all([
            listAll("guests"),
            listAll("entertainments"),
            listAll("photo-videos"),
            api<EventVenues>("/api/v1/event"),
          ])
        : Promise.resolve(null),
    ])
      .then(([loaded, tables, bill]) => {
        if (cancelled) return;
        if (bill) setParty({ guests: bill[0], entertainments: bill[1], "photo-videos": bill[2] });
        if (resourceKey === "tasks") {
          // Open tasks first, soonest deadline first; undated tasks after dated ones.
          (loaded as Task[]).sort(
            (a, b) =>
              Number(a.done) - Number(b.done) ||
              (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999") ||
              a.id - b.id,
          );
        }
        // Show (and search by) who each guest's plus-one is.
        const tableNumbers = new Map(tables.map((table) => [table.id, tableNumber(table)]));
        setRecords(
          resourceKey === "guests"
            ? (loaded as Guest[]).map((guest) => ({
                ...guest,
                partner_label: partnerLabel(guest, loaded as Guest[]),
                table_number: guest.table_id === null ? null : (tableNumbers.get(guest.table_id) ?? guest.table_id),
              }))
            : bill
              ? markOptions(loaded as Venue[], pickedVenues(bill[3]))
              : loaded,
        );
      })
      .catch((error) => {
        if (cancelled) return;
        setRecords([]);
        showToast(tServer((error as Error).message) || t("Could not load this list."), true);
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [config.endpoint, reloadCount, showToast, resourceKey]);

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
    try {
      await api(`/api/v1/guests/${guest.id}/rsvp`, { method: "PATCH", body: { status } });
      showToast(t("RSVP updated for the guest and their plus-one."));
    } catch (error) {
      showToast(tServer((error as Error).message) || t("Could not update RSVP."), true);
    } finally {
      setSavingRsvp(null);
      reload();
    }
  }

  async function toggleTask(task: Task) {
    const done = !task.done;
    // Tick the box right away; undo the tick if saving fails.
    const setDone = (value: boolean) =>
      setRecords((current) => current.map((record) => (record.id === task.id ? { ...record, done: value } : record)));
    setDone(done);
    setSavingTask(task.id);
    try {
      await api(`${config.endpoint}/${task.id}`, { method: "PATCH", body: { done } });
      reload();
    } catch (error) {
      setDone(!done);
      showToast(tServer((error as Error).message) || t("Could not update the task."), true);
    } finally {
      setSavingTask(null);
    }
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
    try {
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
    } catch (error) {
      showToast(tServer((error as Error).message) || t("Could not create the RSVP link."), true);
    } finally {
      setCopyingLink(null);
    }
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
    try {
      await api(`${config.endpoint}/${id}`, { method: "DELETE" });
      reload();
      reloadFiles();
      const entryId = await findDeleteEntry(id).catch(() => null);
      showToast(
        config.phrases.deleted,
        false,
        entryId === null ? undefined : { label: t("Undo"), onClick: () => undoDelete(entryId) },
      );
    } catch (error) {
      showToast(tServer((error as Error).message) || t("Could not delete this item."), true);
    }
  }

  async function undoDelete(entryId: number) {
    try {
      await undoChange(entryId);
      showToast(t("Change undone."));
      reload();
      reloadFiles();
    } catch (error) {
      showToast(tServer((error as Error).message) || t("Could not undo this change."), true);
    }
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
        {loading && <Loading />}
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
                          <>
                            <span className="guest-name">
                              <NavIcon name="person" />
                              {String(record.name)}
                            </span>
                            {Boolean(record.partner_label) && (
                              <span className="guest-partner">{String(record.partner_label)}</span>
                            )}
                            <GuestExtras guest={record as Guest} />
                            <GuestMessage message={record.rsvp_message} />
                          </>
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
            reloadFiles();
            reload();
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
