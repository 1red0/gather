/** What the columns of a list show (ResourcePage). */
import type { ReactNode } from "react";

import type { ApiRecord } from "@/shared/client/api";
import { confirmedText } from "@/features/expenses/model/guests-counted";
import type { PaymentLine } from "@/features/expenses/model/payment-report";
import type { VenueOption } from "@/features/expenses/model/venue-choice";
import { daysUntil, dueLabel, formatDate, humanize, plainText } from "@/shared/client/format";
import { enumLabel, isEmpty, isPriceField } from "../model/record-text";
import type { ShownGuest, Guest, Task } from "@/shared/domain/records";
import { t } from "@/shared/i18n";

import { PlaceIcon } from "@/shared/ui/PlaceIcon";
import { ATTIRE_ICON, DECOR_ICON, GUEST_ICON, OTHER_EXPENSE_ICON, SERVICE_ICON } from "@/shared/ui/icon-names";
import { BadgeIcon } from "@/shared/ui/Icons";
import { MenuIcon } from "@/shared/ui/MenuIcon";
import { usePlanner } from "@/shared/ui/PlannerContext";
import { PlannerLink } from "@/shared/ui/PlannerLink";

import { ContactList } from "./ContactLinks";

const BADGE_FIELDS = new Set([
  "guest_type",
  "table_type",
  "decoration_type",
  "attire_type",
  "type",
  "category",
  "attire_category",
]);

/** The icons of the badges that have them, by column and value. */
const BADGE_ICONS = new Map<string, Partial<Record<string, string>>>([
  ["category", OTHER_EXPENSE_ICON],
  ["attire_category", ATTIRE_ICON],
  ["decoration_type", DECOR_ICON],
  ["guest_type", GUEST_ICON],
  ["type", SERVICE_ICON],
]);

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

/** What a guest's answer about a ceremony reads as; anything else is no answer yet. */
const ANSWERS = new Map<unknown, { mark: string; title: () => string }>([
  ["yes", { mark: " ✓", title: () => t("Coming") }],
  ["no", { mark: " ✕", title: () => t("Not coming") }],
]);

/** One ceremony, with the guest's own answer: ✓ coming, ✕ not coming, nothing while unanswered. */
function CeremonyBadge({ kind, label, answer }: { kind: "church" | "city_hall"; label: string; answer: unknown }) {
  const given = ANSWERS.get(answer);
  const title = given?.title() ?? t("Awaiting reply");
  return (
    <span className={`type-badge type-${kind}${answer === "no" ? " is-declined" : ""}`} title={`${label}: ${title}`}>
      <PlaceIcon kind={kind} bare />
      {label}
      {given?.mark}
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

/** A saved link, opened in a new tab; nothing for an address that isn't a web page's. */
export function WebLink({ url, className, children }: { url: unknown; className: string; children: string }) {
  if (typeof url !== "string" || !/^https?:\/\//i.test(url)) return null;
  return (
    <a className={className} href={url} target="_blank" rel="noopener noreferrer">
      {children} ↗
    </a>
  );
}

/** The record's private notes, under its first column (tasks show them in their own column). */
export function NoteLine({ notes }: { notes: unknown }) {
  if (typeof notes !== "string" || !notes) return null;
  return (
    <span className="record-note" title={notes}>
      <span className="visually-hidden">{t("Private notes")}: </span>
      {notes}
    </span>
  );
}

export function Muted({ children }: { children?: string }) {
  return <span className="cell-muted">{children ?? t("Not set")}</span>;
}

/** A venue that isn't the one picked for its type: nothing is owed to it, so it says what it would cost. */
function NotPickedCell({ line, option }: { line?: PaymentLine | undefined; option: VenueOption }) {
  const { formatMoney } = usePlanner();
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

/** An offer, or something turned down: it isn't in the budget, so nothing is left to pay. */
function NotBookedCell({ line, status }: { line?: PaymentLine | undefined; status: unknown }) {
  const { formatMoney } = usePlanner();
  return (
    <span className="pay-cell">
      <span className="pay-badge">{enumLabel("booking_status", status)}</span>
      <small>{t("Not in the budget")}</small>
      {line && <small className="pay-left">{t("{amount} paid", { amount: formatMoney(line.paid) })}</small>}
    </span>
  );
}

function PaidAbove({ line: { above } }: { line: PaymentLine }) {
  const { formatMoney } = usePlanner();
  if (above === 0) return null;
  return <small className="pay-left">{t("{amount} above the cost", { amount: formatMoney(above) })}</small>;
}

const PaidCell = ({ line }: { line: PaymentLine }) => (
  <span className="pay-cell">
    <span className="pay-badge is-paid">{t("Paid")}</span>
    <PaidAbove line={line} />
  </span>
);

/** What was paid and what is left to pay, with the due date. */
function LeftToPayCell({ line }: { line: PaymentLine }) {
  const { formatMoney } = usePlanner();
  const partial = line.status === "partial";
  return (
    <span className="pay-cell">
      <span className={`pay-badge${partial ? " is-partial" : ""}`}>
        {partial
          ? t("{amount} paid", { amount: formatMoney(line.paid) })
          : t(line.cost === null ? "No price" : "Not paid")}
      </span>
      {line.remaining != null && line.remaining > 0 && (
        <small className="pay-left">{t("Left to pay: {amount}", { amount: formatMoney(line.remaining) })}</small>
      )}
      {line.confirmed_so_far !== null && <small>{confirmedText(line.confirmed_so_far)}</small>}
      <PaidAbove line={line} />
      {line.due_date && (
        <small className={daysUntil(line.due_date) < 0 ? "is-overdue" : undefined}>{dueLabel(line.due_date)}</small>
      )}
    </span>
  );
}

/** Where the paying of something stands; `booking` is a vendor's stage, which a venue doesn't have. */
export function PaymentCell({
  line,
  option,
  booking,
}: {
  line?: PaymentLine | undefined;
  option?: VenueOption | undefined;
  booking?: unknown;
}) {
  if (booking !== undefined && booking !== "booked") return <NotBookedCell line={line} status={booking} />;
  if (option && !option.counted) return <NotPickedCell line={line} option={option} />;
  if (!line) return <Muted />;
  return line.status === "paid" ? <PaidCell line={line} /> : <LeftToPayCell line={line} />;
}

export function DueCell({ record }: { record: Pick<Task, "due_date"> & Partial<Task> }) {
  if (!record.due_date) return <Muted>{t("No date")}</Muted>;
  const overdue = !record.done && daysUntil(record.due_date) < 0;
  return (
    <span className="due-cell">
      {[formatDate(record.due_date), record.due_time].filter(Boolean).join(", ")}
      {!record.done && <small className={overdue ? "is-overdue" : undefined}>{dueLabel(record.due_date)}</small>}
    </span>
  );
}

/** A fixed value on a coloured badge, with its icon when it has one. */
function BadgeCell({ field, value }: { field: string; value: unknown }) {
  const icon = BADGE_ICONS.get(field)?.[plainText(value)];
  return (
    <span className={`type-badge type-${plainText(value)}`}>
      {icon && <BadgeIcon name={icon} />}
      {enumLabel(field, value) ?? humanize(value)}
    </span>
  );
}

function MenuCell({ value }: { value: unknown }) {
  return (
    <span className="menu-with-icon">
      <MenuIcon kind={value === "vegetarian" ? "vegetarian" : "standard"} />
      {enumLabel("menu_type", value)}
    </span>
  );
}

function PriceCell({ value }: { value: unknown }) {
  const { formatMoney } = usePlanner();
  return <>{formatMoney(Number(value))}</>;
}

const LongTextCell = ({ value }: { value: unknown }) => <span className="cell-wrap">{plainText(value)}</span>;

const SideCell = ({ value }: { value: unknown }) =>
  value === "none" ? (
    <span className="type-badge type-none">{t("No side")}</span>
  ) : (
    <>{enumLabel("guest_side", value)}</>
  );

/** Who doesn't come has no place to wait for. */
function TableCell({ guest: { table_id, table_number, rsvp_status } }: { guest: ShownGuest }) {
  if (table_id !== null)
    return (
      <PlannerLink className="table-link" href={`/seating?table=${table_id}`} title={t("See who sits there")}>
        {t("Table {id}", { id: table_number ?? table_id })}
      </PlannerLink>
    );
  return <Muted>{rsvp_status === "no" ? "—" : t("No table")}</Muted>;
}

/** Columns that say something about the whole record, also when their own field is empty. */
const RECORD_CELLS = new Map<string, (record: ApiRecord) => ReactNode>([
  ["ceremonies", (record) => <CeremoniesCell guest={record as Guest} />],
  ["table_id", (record) => <TableCell guest={record as ShownGuest} />],
  ["team_menus", (record) => <TeamMenusCell record={record} />],
  ["contact_summary", (record) => <ContactList record={record} otherwise={<Muted />} />],
  ["due_date", (record) => <DueCell record={record as Task} />],
]);

/** Columns with a look of their own once they hold a value. */
const VALUE_CELLS = new Map<string, (value: unknown, record: ApiRecord) => ReactNode>([
  ["notes", (value) => <LongTextCell value={value} />],
  ["description", (value) => <LongTextCell value={value} />],
  ["guest_side", (value) => <SideCell value={value} />],
  ["menu_type", (value) => <MenuCell value={value} />],
]);

/** One column of a record. */
export function Cell({ record, field }: { record: ApiRecord; field: string }) {
  const value = record[field];
  const ofRecord = RECORD_CELLS.get(field);
  if (ofRecord) return ofRecord(record);
  if (isEmpty(value)) return <Muted />;
  if (isPriceField(field)) return <PriceCell value={value} />;
  if (BADGE_FIELDS.has(field)) return <BadgeCell field={field} value={value} />;
  return VALUE_CELLS.get(field)?.(value, record) ?? enumLabel(field, value) ?? plainText(value);
}
