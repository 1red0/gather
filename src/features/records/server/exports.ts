import type { Selectable } from "kysely";

import { hidesMoney } from "@/server/budget-access";
import type { DB } from "@/server/db";
import type { TablesTable } from "@/server/db/tables/seating";
import { convertRon, FALLBACK_RATE, type Currency } from "@/shared/domain/currency";

import { currentRate } from "@/features/expenses/server/exchange-rates";
import { toGuest, type Guest } from "@/features/guests/server/guest-model";
import { tableTypeOrder } from "@/features/seating/server/table-summary";

/*
 * CSV downloads for vendors and spreadsheets. Cells that a spreadsheet would
 * run as a formula (=, +, -, @ …) are prefixed with an apostrophe.
 */

type Cell = string | number | null | undefined;

function csvCell(value: Cell): string {
  if (value === null || value === undefined) return "";
  let text = String(value);
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function toCsv(header: string[], rows: Cell[][]): string {
  // The BOM makes Excel read the file as UTF-8 (names with diacritics).
  return `\uFEFF${[header, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n")}\r\n`;
}

export function csvResponse(filename: string, csv: string): Response {
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}

const label = (value: string) => value.replaceAll("_", " ");
const CEREMONY_LABEL = new Map<string | null, string>([
  ["yes", "Yes"],
  ["no", "No"],
]);
/** Empty when not invited; otherwise the guest's answer, or "Invited" until they answer. */
const ceremonyCell = (invited: boolean, answer: string | null) =>
  invited ? (CEREMONY_LABEL.get(answer) ?? "Invited") : "";
/** "child, vegetarian": each child's menu, in order. */
const childMenusCell = (guest: Guest) => guest.children_menus.join(", ");
const RSVP_LABEL: Record<string, string> = { yes: "Yes", no: "No", pending: "Awaiting reply" };

async function loadAll(db: DB) {
  const [guestRows, tables] = await Promise.all([
    db.selectFrom("guests").selectAll().orderBy("name").execute(),
    db.selectFrom("tables").selectAll().orderBy(tableTypeOrder).orderBy("id").execute(),
  ]);
  return { guests: guestRows.map(toGuest), tables };
}

/** Each table's number and name, by its id. */
const tableNames = (tables: Array<Pick<Selectable<TablesTable>, "id" | "name" | "table_number">>) =>
  new Map(tables.map(({ id, name, table_number }) => [id, name ? `${table_number} · ${name}` : String(table_number)]));

/** Gives a guest's other half, whichever of the two the link is kept on. */
function partners(guests: Guest[]): (guest: Guest) => Guest | undefined {
  const byId = new Map(guests.map((guest) => [guest.id, guest]));
  return (guest) =>
    guest.partner_id !== null ? byId.get(guest.partner_id) : guests.find((other) => other.partner_id === guest.id);
}

type Column = [header: string, cell: (guest: Guest) => Cell];

/** The gifts in the given currency, at today's rate. */
async function giftColumn(db: DB, currency: Currency): Promise<Column> {
  const { rate } = currency === "EUR" ? await currentRate(db) : FALLBACK_RATE;
  return [
    `Gift (${currency})`,
    ({ gift_amount: gift }) => (gift == null ? null : Math.round(convertRon(gift, currency, rate) * 100) / 100),
  ];
}

/** The guest list, with gifts in the given currency for whoever may see them. */
export async function guestListCsv(db: DB, currency: Currency): Promise<string> {
  const { guests, tables } = await loadAll(db);
  const tableName = tableNames(tables);
  const partnerOf = partners(guests);
  const columns: Column[] = [
    ["Name", (guest) => guest.name],
    ["Type", (guest) => label(guest.guest_type)],
    ["Side", (guest) => (guest.guest_side === "none" ? "" : label(guest.guest_side))],
    ["RSVP", (guest) => RSVP_LABEL[guest.rsvp_status]],
    ["Menu", (guest) => label(guest.menu_type)],
    ["Table", (guest) => (guest.table_id === null ? "" : tableName.get(guest.table_id))],
    ["Church", (guest) => ceremonyCell(guest.attends_church, guest.church_answer)],
    ["City Hall", (guest) => ceremonyCell(guest.attends_city_hall, guest.city_hall_answer)],
    ["Plus-one / partner", (guest) => partnerOf(guest)?.name],
    ["Children", (guest) => guest.children_count || ""],
    ["Children's menus", childMenusCell],
    ["Phone", (guest) => guest.phone],
    ...(hidesMoney() ? [] : [await giftColumn(db, currency)]),
    ["Notes", (guest) => guest.notes],
    ["Guest's message", (guest) => guest.rsvp_message],
  ];
  return toCsv(
    columns.map(([header]) => header),
    guests.map((guest) => columns.map(([, cell]) => cell(guest))),
  );
}

export async function seatingCsv(db: DB): Promise<string> {
  const { guests, tables } = await loadAll(db);
  const rows: Cell[][] = [];
  for (const table of tables) {
    const seated = guests.filter((guest) => guest.table_id === table.id && guest.rsvp_status !== "no");
    for (const guest of seated) {
      rows.push([
        table.table_number,
        table.name,
        label(table.table_type),
        guest.name,
        label(guest.menu_type),
        RSVP_LABEL[guest.rsvp_status],
        guest.children_count || "",
        childMenusCell(guest),
      ]);
    }
  }
  return toCsv(["Table", "Table name", "Table type", "Guest", "Menu", "RSVP", "Children", "Children's menus"], rows);
}

const CHILD_MENU_LABEL: Record<string, string> = {
  child: "Children's standard menu",
  vegetarian: "Children's vegetarian menu",
};

/** One row per child: their parents, the parents' answer, the table and the child's menu. */
export async function childrenCsv(db: DB): Promise<string> {
  const { guests, tables } = await loadAll(db);
  const tableName = tableNames(tables);
  const partnerOf = partners(guests);
  const order = { yes: 0, pending: 1, no: 2 };
  const rows: Cell[][] = guests
    .filter((guest) => guest.children_count > 0)
    .sort((a, b) => order[a.rsvp_status] - order[b.rsvp_status] || a.name.localeCompare(b.name))
    .flatMap((guest) => {
      const partner = partnerOf(guest);
      // A plus-one sits with the guest who brought them.
      const tableId =
        partner && guest.partner_id === null && partner.partner_id === guest.id ? partner.table_id : guest.table_id;
      return guest.children_menus.map((menu, index) => [
        guest.name,
        partner?.name,
        guest.rsvp_status !== "yes" && (guest.church_answer === "yes" || guest.city_hall_answer === "yes")
          ? "Ceremony only"
          : RSVP_LABEL[guest.rsvp_status],
        tableId === null ? "" : tableName.get(tableId),
        index + 1,
        guest.children_count,
        CHILD_MENU_LABEL[menu] ?? menu,
      ]);
    });
  return toCsv(["Parent", "Partner", "RSVP", "Table", "Child", "Children in family", "Menu"], rows);
}
