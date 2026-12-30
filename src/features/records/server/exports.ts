import type { Selectable } from "kysely";

import type { DB } from "@/server/db";
import type { TablesTable } from "@/server/db/tables/seating";
import { convertRon, FALLBACK_RATE, type Currency } from "@/shared/domain/currency";

import { type Lang, translator } from "@/shared/i18n";

import { enumChoices } from "../model/choices";
import type { Choice } from "../model/resource-config";
import { phoneCell, toCsv, type Cell } from "./csv";
import { currentRate } from "@/features/expenses/server/exchange-rates";
import { toGuest, type Guest } from "@/features/guests/server/guest-model";
import { tableTypeOrder } from "@/features/seating/server/table-summary";

/*
 * The lists as CSV files, for vendors and spreadsheets. The API's own language
 * is English; the app asks for the reader's.
 */

/** The headings and values in a language. */
function wordsIn(lang: Lang) {
  const t = translator(lang);
  /** A value of a fixed list: as the API has it in English, as the app shows it in Romanian. */
  const choice = (name: keyof typeof enumChoices, value: string) =>
    lang === "en"
      ? value.replaceAll("_", " ")
      : t((enumChoices[name] as readonly Choice[]).find(([option]) => option === value)?.[1] ?? value);
  const answers: Record<string, string> = { yes: t("Yes"), no: t("No"), pending: t("Awaiting reply") };
  return {
    t,
    choice,
    rsvp: (status: string) => answers[status] ?? status,
    /** Empty when not invited; otherwise the guest's answer, or that they were asked. */
    ceremony: (invited: boolean, answer: string | null) =>
      invited ? (answers[answer ?? ""] ?? t("Invited (no answer yet)")) : "",
    /** "child, vegetarian": each child's menu, in order. */
    childMenus: (guest: Guest) =>
      guest.children_menus.map((menu) => (menu === "child" ? t("child") : t(menu))).join(", "),
  };
}

/** Everyone, by name in the language's own order: Ș after S, not after Z. */
async function loadAll(db: DB, lang: Lang) {
  const { compare } = new Intl.Collator(lang);
  const [guestRows, tables] = await Promise.all([
    db.selectFrom("guests").selectAll().orderBy("id").execute(),
    db.selectFrom("tables").selectAll().orderBy(tableTypeOrder).orderBy("id").execute(),
  ]);
  return { guests: guestRows.map(toGuest).sort((a, b) => compare(a.name, b.name)), tables };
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

/** The guest list, with gifts in the given currency at today's rate. */
export async function guestListCsv(db: DB, currency: Currency, lang: Lang): Promise<string> {
  const { rate } = currency === "EUR" ? await currentRate(db) : FALLBACK_RATE;
  const { guests, tables } = await loadAll(db, lang);
  const tableName = tableNames(tables);
  const partnerOf = partners(guests);
  const { t, choice, rsvp, ceremony, childMenus } = wordsIn(lang);
  return toCsv(
    lang,
    [
      t("Name"),
      t("Type"),
      t("Side"),
      t("RSVP"),
      t("Menu"),
      t("Table"),
      t("Church"),
      t("City Hall"),
      t("Plus-one / partner"),
      t("Children"),
      t("Children's menus"),
      t("Phone"),
      `${t("Gift")} (${currency})`,
      t("Notes"),
      t("Guest's message"),
    ],
    guests.map((guest) => [
      guest.name,
      choice("guest_type", guest.guest_type),
      guest.guest_side === "none" ? "" : choice("guest_side", guest.guest_side),
      rsvp(guest.rsvp_status),
      choice("menu_type", guest.menu_type),
      guest.table_id === null ? "" : tableName.get(guest.table_id),
      ceremony(guest.attends_church, guest.church_answer),
      ceremony(guest.attends_city_hall, guest.city_hall_answer),
      partnerOf(guest)?.name,
      guest.children_count || "",
      childMenus(guest),
      phoneCell(guest.phone),
      guest.gift_amount == null ? null : Math.round(convertRon(guest.gift_amount, currency, rate) * 100) / 100,
      guest.notes,
      guest.rsvp_message,
    ]),
  );
}

export async function seatingCsv(db: DB, lang: Lang): Promise<string> {
  const { guests, tables } = await loadAll(db, lang);
  const { t, choice, rsvp, childMenus } = wordsIn(lang);
  const rows: Cell[][] = [];
  for (const table of tables) {
    const seated = guests.filter((guest) => guest.table_id === table.id && guest.rsvp_status !== "no");
    for (const guest of seated) {
      rows.push([
        table.table_number,
        table.name,
        choice("table_type", table.table_type),
        guest.name,
        choice("menu_type", guest.menu_type),
        rsvp(guest.rsvp_status),
        guest.children_count || "",
        childMenus(guest),
      ]);
    }
  }
  return toCsv(
    lang,
    [
      t("Table"),
      t("Table name"),
      t("Table type"),
      t("Guest"),
      t("Menu"),
      t("RSVP"),
      t("Children"),
      t("Children's menus"),
    ],
    rows,
  );
}

/** One row per child: their parents, the parents' answer, the table and the child's menu. */
export async function childrenCsv(db: DB, lang: Lang): Promise<string> {
  const { guests, tables } = await loadAll(db, lang);
  const tableName = tableNames(tables);
  const partnerOf = partners(guests);
  const { t, rsvp } = wordsIn(lang);
  const order = { yes: 0, pending: 1, no: 2 };
  const rows: Cell[][] = guests
    .filter((guest) => guest.children_count > 0)
    .sort((a, b) => order[a.rsvp_status] - order[b.rsvp_status])
    .flatMap((guest) => {
      const partner = partnerOf(guest);
      // A plus-one sits with the guest who brought them.
      const tableId =
        partner && guest.partner_id === null && partner.partner_id === guest.id ? partner.table_id : guest.table_id;
      return guest.children_menus.map((menu, index) => [
        guest.name,
        partner?.name,
        guest.rsvp_status !== "yes" && (guest.church_answer === "yes" || guest.city_hall_answer === "yes")
          ? t("Ceremony only")
          : rsvp(guest.rsvp_status),
        tableId === null ? "" : tableName.get(tableId),
        index + 1,
        guest.children_count,
        menu === "child" ? t("Children's standard menu") : t("Children's vegetarian menu"),
      ]);
    });
  return toCsv(
    lang,
    [t("Parent"), t("Partner"), t("RSVP"), t("Table"), t("Child"), t("Children in family"), t("Menu")],
    rows,
  );
}
