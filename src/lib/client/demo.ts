/**
 * Stands in for the API while a visitor tries the app (/demo): it answers the
 * planner's requests from an invented wedding kept in the page's memory, with
 * the rules a visitor can run into. Nothing is sent or stored; reloading the
 * page starts over. Whatever isn't here says that it needs a wedding of one's own.
 */
import type { ExchangeRate } from "@/lib/domain/currency";
import {
  childMenusFor,
  compareTables,
  DEFAULT_TABLE_CAPACITY,
  isCoupleType,
  MAX_TABLE_SEATS,
  MAX_CHILDREN,
  requiresConfirmedRsvp,
  SINGLE_TABLE_TYPES,
  tooManyChildren,
  WEDDING_PARTY_TABLE_NUMBER,
  type PaidTable,
  type TableType,
} from "@/lib/domain/enums";
import { addsUnpricedPayment, PRICE_NEEDED } from "@/lib/domain/price";
import { undoSummary } from "@/lib/domain/undo-summary";
import { currentLang, t } from "@/lib/i18n";

import type { ApiRecord, ApiStandIn } from "./api";
import {
  BLANK,
  DEMO_RATE,
  dayFromNow,
  demoWedding,
  type DemoGuest,
  type DemoRows,
  type DemoSeatingTable,
  type DemoTable,
} from "./demo-wedding";
import { shownLettering, shownLook, shownMaterial, shownPalette } from "./theme";

type Values = Record<string, unknown>;
type EventVenueIds = Record<"venue_id" | "church_venue_id" | "city_hall_venue_id", number | null>;
interface Snap {
  table: DemoTable;
  id: number;
  row: ApiRecord | null;
}
interface Change {
  id: number;
  at: number;
  actor: string;
  action: "create" | "update" | "delete" | "undo";
  entity: DemoTable;
  entity_id: number | null;
  summary: string;
  before: Snap[];
  after: Snap[];
  undone_at: number | null;
}

/** The lists that are plain rows, by their part of the address. */
const LISTS: Record<string, { table: DemoTable; describe: (row: ApiRecord) => string }> = {
  guests: { table: "guests", describe: (row) => `guest ${row.name}` },
  tables: { table: "tables", describe: (row) => `table ${row.table_number}${row.name ? ` (${row.name})` : ""}` },
  venues: { table: "venues", describe: (row) => `venue "${row.name}"` },
  attires: {
    table: "attires",
    describe: (row) => `attire "${row.description || `${row.attire_category} (${row.attire_type})`}"`,
  },
  decorations: { table: "decorations", describe: (row) => `decor "${row.name || row.decoration_type}"` },
  entertainments: { table: "entertainments", describe: (row) => `entertainment "${row.description || row.type}"` },
  "photo-videos": {
    table: "photo_videos",
    describe: (row) => `photo/video "${row.description || String(row.type).replace("_", " ")}"`,
  },
  "other-expenses": { table: "other_expenses", describe: (row) => `other expense "${row.name || row.category}"` },
  tasks: { table: "tasks", describe: (row) => `task "${row.title}"` },
};
const FEATURE = (row: ApiRecord) => `room item ${row.kind}${row.label ? ` "${row.label}"` : ""}`;

/** The wedding's settings that are one word each, and what their history entry says. */
const CHOICES: Record<string, string> = {
  palette: "Changed the wedding colours to",
  look: "Changed the app's look to",
  lettering: "Changed the app's lettering to",
  material: "Changed the app's material to",
};

const same = (left: unknown, right: unknown) => JSON.stringify(left) === JSON.stringify(right);

/** A row as the History page lists its fields: lists inside it (payments, fees) aren't fields. */
const readable = (one: Snap) => ({
  ...one,
  row: one.row && Object.fromEntries(Object.entries(one.row).filter(([, value]) => !Array.isArray(value))),
});

/** The account the demo is seen as. */
const demoAccount = () => ({
  username: "demo",
  email: "demo@example.com",
  role: "editor",
  receipts: "none",
  wedding: { id: 1, name: t("Ana & Mihai (demo)") },
  weddings: 1,
});

/** A new invented wedding, and what answers for it. */
export function demoApi(): ApiStandIn {
  const rows: DemoRows = demoWedding(currentLang());
  // What was picked on the home page.
  Object.assign(rows.event_details[0], {
    palette: shownPalette(),
    look: shownLook(),
    lettering: shownLettering(),
    material: shownMaterial(),
  });
  const history: Change[] = [];
  let lastId = 1000;
  let lastChange = 0;

  const find = <Name extends DemoTable>(table: Name, id: number | null): DemoRows[Name][number] | undefined =>
    (rows[table] as ApiRecord[]).find((row) => row.id === id);
  const get = <Name extends DemoTable>(table: Name, id: number): DemoRows[Name][number] => {
    const row = find(table, id);
    if (!row) throw new Error("Not found");
    return row;
  };
  const snap = (table: DemoTable, id: number): Snap => ({ table, id, row: structuredClone(find(table, id) ?? null) });

  /** Runs a change of these rows and writes it in the history; answers with the entry's id, or null when nothing changed. */
  function change(
    action: Change["action"],
    summary: string | (() => string),
    refs: Array<[DemoTable, number]>,
    work: () => void,
    by?: { actor: string; at: number },
  ): number | null {
    const before = refs.map(([table, id]) => snap(table, id));
    work();
    const after = refs.map(([table, id]) => snap(table, id));
    if (same(before, after)) return null;
    history.unshift({
      id: ++lastChange,
      ...(by ?? { actor: demoAccount().username, at: Date.now() }),
      action,
      entity: refs[0][0],
      entity_id: refs[0][1],
      summary: typeof summary === "string" ? summary : summary(),
      before,
      after,
      undone_at: null,
    });
    return lastChange;
  }

  function put(table: DemoTable, id: number, row: ApiRecord | null): void {
    const list: ApiRecord[] = rows[table];
    const at = list.findIndex((one) => one.id === id);
    if (!row) list.splice(at, at < 0 ? 0 : 1);
    else if (at >= 0) list[at] = row;
    else {
      list.push(row);
      list.sort((a, b) => a.id - b.id);
    }
  }

  function undo(id: number): Change {
    const entry = history.find((one) => one.id === id);
    if (!entry) throw new Error("History entry not found");
    if (entry.undone_at !== null) throw new Error("This change has already been reverted");
    if (entry.after.some((then) => !same(then.row, find(then.table, then.id) ?? null)))
      throw new Error("These records were changed again afterwards. Revert the later changes first.");
    change(
      "undo",
      undoSummary(entry.summary),
      entry.before.map(({ table, id: rowId }) => [table, rowId]),
      () => {
        for (const then of entry.before) put(then.table, then.id, structuredClone(then.row));
      },
    );
    entry.undone_at = Date.now();
    return entry;
  }

  // -------------------------------------------------------------------------
  // Guests and tables
  // -------------------------------------------------------------------------

  const partnerOf = (guest: DemoGuest) =>
    rows.guests.find((other) => other.id === guest.partner_id || other.partner_id === guest.id);
  const pair = (guest: DemoGuest): Array<[DemoTable, number]> =>
    [guest, partnerOf(guest)].filter((one) => !!one).map((one) => ["guests", one.id]);
  const partyTable = () => rows.tables.find((table) => table.table_type === "wedding_party")?.id ?? null;
  const partyGuests = () => rows.guests.filter((guest) => requiresConfirmedRsvp(guest.guest_type));
  const taken = (tableId: number) =>
    rows.guests.filter((guest) => guest.table_id === tableId).reduce((sum, guest) => sum + 1 + guest.children_count, 0);
  const summarize = (table: DemoSeatingTable) => ({
    ...table,
    occupied: taken(table.id),
    available_seats: Math.max(0, table.capacity - taken(table.id)),
  });

  function ensureChildrenFit(total: number): void {
    if (total > MAX_CHILDREN) throw new Error(tooManyChildren(total));
  }

  /** What always holds for a guest, and what their plus-one shares with them. */
  function settle(guest: DemoGuest): void {
    guest.children_count = guest.children_menus.length;
    if (requiresConfirmedRsvp(guest.guest_type)) {
      Object.assign(guest, {
        rsvp_status: "yes",
        table_id: partyTable(),
        attends_church: true,
        attends_city_hall: true,
      });
    }
    for (const [ticked, answer] of [
      ["attends_church", "church_answer"],
      ["attends_city_hall", "city_hall_answer"],
    ])
      if (!guest[ticked]) guest[answer] = null;
    const partner = partnerOf(guest);
    if (!partner || isCoupleType(guest.guest_type)) return;
    for (const field of ["guest_type", "guest_side", "rsvp_status", "table_id", "attends_church", "attends_city_hall"])
      partner[field] = guest[field];
  }

  const newRow = <Name extends DemoTable>(table: Name, values: Values) =>
    ({ id: ++lastId, ...structuredClone(BLANK[table]), ...values }) as DemoRows[Name][number];

  /** Links a plus-one, new or already on the list, to a guest. */
  function link(guest: DemoGuest, partner: DemoGuest): void {
    if (!find("guests", partner.id)) put("guests", partner.id, partner);
    if (partner.gift_amount != null)
      Object.assign(guest, { gift_amount: (guest.gift_amount ?? 0) + partner.gift_amount });
    Object.assign(partner, { gift_amount: null, plus_one: false, partner_id: null });
    Object.assign(guest, { plus_one: true, partner_id: partner.id });
    settle(guest);
  }

  function saveGuest(id: number | null, body: Values): ApiRecord {
    const { partner: plusOne, children_menus: menus, ...values } = body;
    const guest = id === null ? newRow("guests", {}) : get("guests", id);
    if (id === null && isCoupleType(values.guest_type as "bride"))
      throw new Error(`Only one ${values.guest_type} can be added`);
    const partner = plusOne ? newRow("guests", plusOne as Values) : null;
    const children = (menus as unknown[] | undefined)?.length ?? 0;
    if (children > guest.children_count)
      ensureChildrenFit(children + (id === null ? 0 : (partnerOf(guest)?.children_count ?? 0)));
    if (requiresConfirmedRsvp((values.guest_type ?? guest.guest_type) as "bride") && partyTable() === null) {
      const seats = partyGuests().reduce(
        (sum, one) => sum + 1 + one.children_count,
        id === null ? 1 + children + (partner ? 1 : 0) : 0,
      );
      saveTable(null, {
        table_type: "wedding_party",
        capacity: Math.min(MAX_TABLE_SEATS, Math.max(DEFAULT_TABLE_CAPACITY.wedding_party, seats)),
      });
    }
    const seated = Object.keys(body).every((field) => field === "table_id");
    const summary = () => {
      if (id === null)
        return partner ? `Added guest ${guest.name} with plus-one ${partner.name}` : `Added guest ${guest.name}`;
      if (!seated) return `Edited guest ${guest.name}`;
      const table = find("tables", guest.table_id);
      const linked = partnerOf(guest);
      return table
        ? `Seated ${guest.name}${linked ? ` and ${linked.name}` : ""} at table ${table.table_number}`
        : `Removed ${guest.name} from their table`;
    };
    const refs =
      id === null
        ? [
            ["guests", guest.id] as [DemoTable, number],
            ...(partner ? [["guests", partner.id] as [DemoTable, number]] : []),
          ]
        : pair(guest);
    change(id === null ? "create" : "update", summary, refs, () => {
      Object.assign(
        guest,
        values,
        menus !== undefined && { children_menus: childMenusFor((menus as []).length, menus as []) },
      );
      if (id === null) put("guests", guest.id, guest);
      if (partner) link(guest, partner);
      else settle(guest);
    });
    return guest;
  }

  function deleteGuest(id: number) {
    const gone = new Set(pair(get("guests", id)).map(([, guestId]) => guestId));
    rows.guests = rows.guests.filter((guest) => !gone.has(guest.id));
    // As in the app, whoever is deleted leaves the history too.
    for (let at = history.length - 1; at >= 0; at--)
      if (history[at].before.some((one) => one.table === "guests" && gone.has(one.id))) history.splice(at, 1);
    return { ok: true };
  }

  function saveTable(id: number | null, body: Values) {
    const table = id === null ? newRow("tables", {}) : get("tables", id);
    const type = (body.table_type ?? table.table_type) as TableType;
    const others = rows.tables.filter((other) => other.id !== table.id);
    if (SINGLE_TABLE_TYPES.includes(type) && others.some((other) => other.table_type === type))
      throw new Error(`Only one ${type === "parents" ? "parents" : "wedding party"} table is allowed`);
    if (table.table_type === "wedding_party" && type !== "wedding_party")
      throw new Error("The couple and godparents sit at the wedding party table, so it stays one");
    const capacity = Number(
      body.capacity ?? (type === table.table_type ? table.capacity : DEFAULT_TABLE_CAPACITY[type]),
    );
    if (capacity < taken(table.id)) throw new Error("Table capacity cannot be less than its assigned guest count");
    let number = Number(body.table_number ?? table.table_number);
    if (type === "wedding_party") number = WEDDING_PARTY_TABLE_NUMBER;
    else if (!number) for (number = 2; others.some((other) => other.table_number === number);) number++;
    if (type !== "wedding_party" && number === WEDDING_PARTY_TABLE_NUMBER)
      throw new Error(`Table ${number} is kept for the wedding party table`);
    if (others.some((other) => other.table_number === number)) throw new Error(`Table ${number} already exists`);
    // The couple and godparents always sit at the wedding party table.
    const party = type === "wedding_party" ? partyGuests() : [];
    const needed = party.reduce((sum, guest) => sum + 1 + guest.children_count, 0);
    if (needed > capacity)
      throw new Error(`The wedding party table needs at least ${needed} seats for the couple and godparents`);
    change(
      id === null ? "create" : "update",
      () => `${id === null ? "Added" : "Edited"} ${LISTS.tables.describe(table)}`,
      [["tables", table.id], ...party.map((guest): [DemoTable, number] => ["guests", guest.id])],
      () => {
        for (const guest of party) guest.table_id = table.id;
        Object.assign(table, body, { table_type: type, capacity, table_number: number });
        if (id === null) put("tables", table.id, table);
      },
    );
    return summarize(table);
  }

  function deleteTable(id: number) {
    const table = get("tables", id);
    const seated = rows.guests.filter((guest) => guest.table_id === id);
    const unseated = seated.length ? `; ${seated.length} guest${seated.length === 1 ? "" : "s"} unseated` : "";
    change(
      "delete",
      `Deleted ${LISTS.tables.describe(table)}${unseated}`,
      [["tables", id], ...seated.map((guest): [DemoTable, number] => ["guests", guest.id])],
      () => {
        for (const guest of seated) guest.table_id = null;
        put("tables", id, null);
      },
    );
    return { ok: true };
  }

  function setCeremony({ ceremony, guest_ids }: { ceremony: "church" | "city_hall"; guest_ids: number[] }) {
    const [ticked, answer] =
      ceremony === "church" ? ["attends_church", "church_answer"] : ["attends_city_hall", "city_hall_answer"];
    const comes = (guest: DemoGuest) =>
      requiresConfirmedRsvp(guest.guest_type) ||
      guest_ids.includes(guest.id) ||
      guest_ids.includes(partnerOf(guest)?.id ?? 0);
    const changed = rows.guests.filter((guest) => guest[ticked] !== comes(guest));
    if (changed.length) {
      change(
        "update",
        `Invited ${rows.guests.filter(comes).length} guests to the ${ceremony === "church" ? "church" : "City Hall"} ceremony`,
        changed.map((guest) => ["guests", guest.id]),
        () => {
          for (const guest of changed) Object.assign(guest, { [ticked]: !guest[ticked], [answer]: null });
        },
      );
    }
    return rows.guests.filter((guest) => guest[ticked]);
  }

  // -------------------------------------------------------------------------
  // Everything else
  // -------------------------------------------------------------------------

  /** Vendors, expenses and tasks. */
  function saveRow({ table, describe }: (typeof LISTS)[string], id: number | null, body: Values): ApiRecord {
    const row = id === null ? newRow(table, {}) : get(table, id);
    const values = { ...body };
    if (
      Array.isArray(values.payments) &&
      addsUnpricedPayment(table as PaidTable, { ...row, ...values }, values.payments)
    )
      throw new Error(PRICE_NEEDED);
    if (Array.isArray(values.payments))
      values.payments = values.payments.map((payment: Values) => ({
        note: null,
        ...payment,
        id: payment.id ?? ++lastId,
        rate: DEMO_RATE,
      }));
    for (const [day, rate] of [
      ["rate_on", "rate"],
      ["rest_rate_on", "rest_rate"],
    ])
      if (day in values) values[rate] = values[day] && values[day] !== "today" ? DEMO_RATE : null;
    change(
      id === null ? "create" : "update",
      () => `${id === null ? "Added" : "Edited"} ${describe(row)}`,
      [[table, row.id]],
      () => {
        Object.assign(row, values);
        if (id === null) put(table, row.id, row);
      },
    );
    return row;
  }

  function deleteRow({ table, describe }: (typeof LISTS)[string], id: number) {
    change("delete", `Deleted ${describe(get(table, id))}`, [[table, id]], () => put(table, id, null));
    return { ok: true };
  }

  const settings = () => rows.event_details[0];
  function place(id: number | null) {
    const venue = find("venues", id);
    return {
      venue_id: venue?.id ?? null,
      location_name: venue?.name ?? null,
      location_address: venue?.address ?? null,
      location_url: venue?.map_url ?? null,
    };
  }
  function event() {
    const saved = settings() as ApiRecord & EventVenueIds;
    return {
      event_date: saved.event_date,
      event_time: saved.event_time,
      ...place(saved.venue_id),
      church: { date: saved.church_date, time: saved.church_time, ...place(saved.church_venue_id) },
      city_hall: { date: saved.city_hall_date, time: saved.city_hall_time, ...place(saved.city_hall_venue_id) },
    };
  }
  const invitation = () => ({
    design: settings().invitation_design,
    names: settings().invitation_names,
    message: settings().invitation_message,
    suggested_names: null,
    event_date: settings().event_date,
  });
  const budget = () => ({ amount: settings().budget_amount, currency: settings().budget_currency ?? "RON" });
  const setSettings = (summary: string, values: Values) =>
    change("update", summary, [["event_details", 1]], () => Object.assign(settings(), values));

  const room = () => ({
    width: rows.room_plan[0].width,
    length: rows.room_plan[0].length,
    saved: true,
    features: rows.room_features,
  });
  function placeTables(items: Array<{ id: number; x: number; y: number; rotation?: number; shape?: string | null }>) {
    const summary =
      items.length === 1
        ? `Moved ${LISTS.tables.describe(get("tables", items[0].id))} on the room plan`
        : `Arranged ${items.length} tables on the room plan`;
    const change_id = change(
      "update",
      summary,
      items.map(({ id }) => ["tables", id]),
      () => {
        for (const { id, x, y, rotation, shape } of items)
          Object.assign(
            get("tables", id),
            { plan_x: x, plan_y: y },
            rotation !== undefined && { plan_rotation: rotation },
            shape !== undefined && { plan_shape: shape },
          );
      },
    );
    return { tables: items.map(({ id }) => summarize(get("tables", id))), change_id };
  }

  /** The address without /api/v1, split; `body` is what the screen sent. */
  function answer(method: string, [first, second, third]: string[], body: Values): unknown {
    const id = Number(second);
    const list = LISTS[first];
    switch (`${method} ${first}`) {
      case "GET overview":
        return Object.fromEntries(
          Object.entries(LISTS).map(([key, { table }]) => [
            key,
            key === "tables" ? [...rows.tables].sort(compareTables).map(summarize) : rows[table],
          ]),
        );
      case "GET exchange-rate":
        return { rate: DEMO_RATE, date: dayFromNow(0), source: "Demo" } satisfies ExchangeRate;
      case "GET history":
        return history.map((entry) => ({
          ...entry,
          before: entry.before.map(readable),
          after: entry.after.map(readable),
        }));
      case "POST history":
        return undo(id);
      case "GET event":
        return event();
      case "PATCH event":
      case "PUT event":
        if (second === "ceremony-guests") return setCeremony(body as Parameters<typeof setCeremony>[0]);
        setSettings("Edited the event details", body);
        return event();
      case "GET budget":
        return budget();
      case "PUT budget": {
        const { amount, currency } = body;
        const change_id = setSettings(
          amount === null ? "Removed the wedding budget" : `Set the wedding budget to ${amount} ${currency}`,
          { budget_amount: amount, budget_currency: amount === null ? null : currency },
        );
        return { ...body, change_id };
      }
      case "GET invitation":
        return invitation();
      case "PUT invitation": {
        const change_id = setSettings("Changed the guests' invitation", {
          invitation_design: body.design,
          invitation_names: body.names,
          invitation_message: body.message,
        });
        return { ...body, change_id };
      }
      case "GET room":
        return room();
      case "PUT room": {
        if (second === "tables") return placeTables(body.tables as Parameters<typeof placeTables>[0]);
        const change_id = change(
          "update",
          `Set the room size to ${body.width} × ${body.length} m`,
          [["room_plan", 1]],
          () => Object.assign(rows.room_plan[0], body),
        );
        return { ...room(), change_id };
      }
      case "POST room": {
        const feature = newRow("room_features", body);
        const change_id = change("create", `Added ${FEATURE(feature)}`, [["room_features", feature.id]], () =>
          put("room_features", feature.id, feature),
        );
        return { feature, change_id };
      }
      case "PATCH room": {
        const feature = get("room_features", Number(third));
        const moved = Object.keys(body).every((field) => field === "x" || field === "y");
        const change_id = change(
          "update",
          `${moved ? "Moved" : "Edited"} ${FEATURE(feature)}`,
          [["room_features", feature.id]],
          () => Object.assign(feature, body),
        );
        return { feature, change_id };
      }
      case "DELETE room": {
        const feature = get("room_features", Number(third));
        return {
          ok: true,
          change_id: change("delete", `Deleted ${FEATURE(feature)}`, [["room_features", feature.id]], () =>
            put("room_features", feature.id, null),
          ),
        };
      }
    }
    if (first in CHOICES) {
      if (method === "GET") return { [first]: settings()[first] };
      return { ...body, change_id: setSettings(`${CHOICES[first]} ${body[first]}`, body) };
    }
    if (list && method === "GET" && !second)
      return first === "tables" ? [...rows.tables].sort(compareTables).map(summarize) : rows[list.table];
    if (first === "guests" && third === "rsvp") {
      const guest = get("guests", id);
      change("update", `Set RSVP of ${guest.name} to ${body.status}`, pair(guest), () =>
        settle(Object.assign(guest, { rsvp_status: body.status })),
      );
      return guest;
    }
    if (first === "guests" && third === "partner") {
      const guest = get("guests", id);
      const partner =
        method === "DELETE"
          ? partnerOf(guest)!
          : body.new_partner
            ? newRow("guests", body.new_partner as Values)
            : get("guests", Number(body.partner_guest_id));
      if (method !== "DELETE") ensureChildrenFit(guest.children_count + partner.children_count);
      const refs: Array<[DemoTable, number]> = [
        ["guests", guest.id],
        ["guests", partner.id],
      ];
      if (method === "DELETE")
        change("update", `Unpaired ${guest.name} from their plus-one`, refs, () =>
          [guest, partner].forEach((one) => Object.assign(one, { partner_id: null, plus_one: false })),
        );
      else change("update", `Paired ${guest.name} with ${partner.name}`, refs, () => link(guest, partner));
      return guest;
    }
    if (list && !third) {
      const row = method === "POST" ? null : id;
      if (method === "DELETE")
        return first === "guests" ? deleteGuest(id) : first === "tables" ? deleteTable(id) : deleteRow(list, id);
      if (first === "guests") return saveGuest(row, body);
      if (first === "tables") return saveTable(row, body);
      return saveRow(list, row, body);
    }
    throw new Error(
      first === "guests" && third === "rsvp-link"
        ? t("The demo has no links to send. In a wedding of your own, each guest gets one.")
        : t("This works in a wedding of your own. Make an account to try it."),
    );
  }

  // What the history starts with: changes really made, so they can be reverted.
  const hoursAgo = (hours: number, actor: string) => ({ actor, at: Date.now() - hours * 3_600_000 });
  const guestNamed = (name: string) => rows.guests.find((guest) => guest.name === name)!;
  const rings = rows.tasks.find((task) => task.id === 8)!;
  rings.done = false;
  change(
    "update",
    `Edited ${LISTS.tasks.describe(rings)}`,
    [["tasks", rings.id]],
    () => Object.assign(rings, { done: true }),
    hoursAgo(52, "mihai"),
  );
  const answered = guestNamed("Cosmin Albu");
  answered.rsvp_status = "pending";
  change(
    "update",
    "Cosmin Albu replied through their RSVP link: will attend",
    [["guests", answered.id]],
    () => Object.assign(answered, { rsvp_status: "yes" }),
    hoursAgo(27, "RSVP link"),
  );
  const [mirela, table] = [guestNamed("Mirela Oprea"), rows.tables[7]];
  const both = [mirela, partnerOf(mirela)!];
  for (const guest of both) guest.table_id = null;
  change(
    "update",
    `Seated ${both[0].name} and ${both[1].name} at table ${table.table_number}`,
    pair(mirela),
    () => both.forEach((guest) => Object.assign(guest, { table_id: table.id })),
    hoursAgo(3, "ana"),
  );

  return async (path, method, body) => {
    const parts = path.split("?")[0].split("/").slice(2);
    const result =
      parts[0] === "auth"
        ? parts[1] === "me"
          ? demoAccount()
          : null
        : answer(method, parts.slice(1), (body ?? {}) as Values);
    // A copy, as from a server: a screen may change what it was given.
    return structuredClone(result);
  };
}
