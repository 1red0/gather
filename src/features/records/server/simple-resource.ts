import type { Kysely } from "kysely";
import type { z } from "zod";

import { audited } from "@/server/audit";
import { getDb, type Database } from "@/server/db";
import {
  ATTIRE_TYPES,
  DECORATION_TYPES,
  ENTERTAINMENT_TYPES,
  PAID_TABLES,
  PHOTO_VIDEO_TYPES,
  type PaidTable,
} from "@/shared/domain/enums";
import {
  attireCreateSchema,
  attireUpdateSchema,
  decorationCreateSchema,
  decorationUpdateSchema,
  entertainmentCreateSchema,
  entertainmentUpdateSchema,
  EXPENSE_DETAILS_NEEDED,
  lacksExpenseDetails,
  otherExpenseCreateSchema,
  otherExpenseUpdateSchema,
  photoVideoCreateSchema,
  photoVideoUpdateSchema,
  type PaymentInput,
  taskCreateSchema,
  taskUpdateSchema,
  venueCreateSchema,
  venueUpdateSchema,
} from "@/shared/domain/schemas";
import { addsUnpricedPayment, PRICE_NEEDED } from "@/shared/domain/price";
import {
  HttpError,
  definedFields,
  notFound,
  parseEnum,
  parseId,
  parsePagination,
  readJson,
  respond,
  type RouteParams,
} from "@/server/http";

import { attachmentRefs, detachFiles } from "@/features/attachments/server/attachment-rows";
import {
  fillItemRates,
  loadPayments,
  paymentRefs,
  rateChanges,
  ratesForItem,
  ratesForPayments,
  replacePayments,
  type ChosenDays,
  type PaymentLookup,
} from "@/features/expenses/server/payments";

type SimpleTable =
  "venues" | "attires" | "decorations" | "entertainments" | "photo_videos" | "other_expenses" | "tasks";

/**
 * A resource with plain create/read/update/delete behavior and no
 * cross-record rules. Guests and tables have their own services.
 */
export interface SimpleResource<T extends SimpleTable = SimpleTable> {
  table: T;
  /** Used in "… not found" messages. */
  label: string;
  createSchema: z.ZodType<Record<string, unknown>>;
  updateSchema: z.ZodType<Record<string, unknown>>;
  /** Optional `/by-type/{value}` filter. */
  filter?: { column: keyof Database[T] & string; values: readonly string[]; label: string };
  /** Shapes a stored row for the API (e.g. 0/1 into booleans). */
  toApi?: (row: Record<string, unknown>) => Record<string, unknown>;
  /** A short name for one record, used in the change history. */
  describe: (row: Record<string, unknown>) => string;
  /** Rejects an update (by throwing an HttpError) that would break this record or another. */
  checkUpdate?: (
    db: import("kysely").Kysely<Database>,
    existing: Record<string, unknown>,
    changes: Record<string, unknown>,
  ) => Promise<void>;
}

/** A venue's fees as the API returns them: always a list. */
function parseFees(value: unknown): Array<{ name: string; amount: number }> {
  if (typeof value !== "string" || !value) return [];
  try {
    const fees = JSON.parse(value);
    return Array.isArray(fees)
      ? fees.map((fee) => ({ name: String(fee?.name ?? ""), amount: Number(fee?.amount ?? 0) }))
      : [];
  } catch {
    return [];
  }
}

const text = (value: unknown, fallback: string) => (value == null || value === "" ? fallback : String(value));
const humanType = (value: unknown) => String(value ?? "").replaceAll("_", " ");

export const venuesResource: SimpleResource<"venues"> = {
  table: "venues",
  label: "Venue",
  createSchema: venueCreateSchema,
  updateSchema: venueUpdateSchema,
  toApi: (row) => ({ ...row, fees: parseFees(row.fees) }),
  describe: (row) => `venue "${text(row.name, "unnamed")}"`,
  // The event's restaurant, church and City Hall must keep their type.
  checkUpdate: async (db, existing, changes) => {
    if (changes.venue_type === undefined || changes.venue_type === existing.venue_type) return;
    const id = Number(existing.id);
    const used = await db
      .selectFrom("event_details")
      .select("id")
      .where((eb) =>
        eb.or([eb("venue_id", "=", id), eb("church_venue_id", "=", id), eb("city_hall_venue_id", "=", id)]),
      )
      .executeTakeFirst();
    if (used)
      throw new HttpError(
        409,
        "This venue is chosen on the Event page. Choose another venue there before changing its type.",
      );
  },
};

export const attiresResource: SimpleResource<"attires"> = {
  table: "attires",
  label: "Attire",
  createSchema: attireCreateSchema,
  updateSchema: attireUpdateSchema,
  filter: { column: "attire_type", values: ATTIRE_TYPES, label: "attire_type" },
  describe: (row) =>
    `attire "${text(row.description, `${humanType(row.attire_category ?? "other")} (${humanType(row.attire_type)})`)}"`,
};

export const decorationsResource: SimpleResource<"decorations"> = {
  table: "decorations",
  label: "Decoration",
  createSchema: decorationCreateSchema,
  updateSchema: decorationUpdateSchema,
  filter: { column: "decoration_type", values: DECORATION_TYPES, label: "decoration_type" },
  describe: (row) => `decor "${text(row.name, humanType(row.decoration_type ?? "other"))}"`,
};

export const entertainmentsResource: SimpleResource<"entertainments"> = {
  table: "entertainments",
  label: "Entertainment",
  createSchema: entertainmentCreateSchema,
  updateSchema: entertainmentUpdateSchema,
  filter: { column: "type", values: ENTERTAINMENT_TYPES, label: "entertainment_type" },
  describe: (row) => `entertainment "${text(row.description, humanType(row.type))}"`,
};

export const photoVideosResource: SimpleResource<"photo_videos"> = {
  table: "photo_videos",
  label: "Photo/video service",
  createSchema: photoVideoCreateSchema,
  updateSchema: photoVideoUpdateSchema,
  filter: { column: "type", values: PHOTO_VIDEO_TYPES, label: "photo_video_type" },
  describe: (row) => `photo/video "${text(row.description, humanType(row.type))}"`,
};

export const otherExpensesResource: SimpleResource<"other_expenses"> = {
  table: "other_expenses",
  label: "Expense",
  createSchema: otherExpenseCreateSchema,
  updateSchema: otherExpenseUpdateSchema,
  describe: (row) => `other expense "${text(row.name, humanType(row.category ?? "other"))}"`,
  // One saved before details were asked for can still be paid or priced without them.
  checkUpdate: async (_db, existing, changes) => {
    if (changes.name === undefined && changes.category === undefined) return;
    if (lacksExpenseDetails({ ...existing, ...changes })) throw new HttpError(422, `name: ${EXPENSE_DETAILS_NEEDED}`);
  },
};

/** The resource of each table whose rows cost money. */
export const PAID_RESOURCES: Record<PaidTable, Pick<SimpleResource, "label" | "describe">> = {
  venues: venuesResource,
  attires: attiresResource,
  decorations: decorationsResource,
  entertainments: entertainmentsResource,
  photo_videos: photoVideosResource,
  other_expenses: otherExpensesResource,
};

export const tasksResource: SimpleResource<"tasks"> = {
  table: "tasks",
  label: "Task",
  createSchema: taskCreateSchema,
  updateSchema: taskUpdateSchema,
  toApi: (row) => ({ ...row, done: Boolean(row.done) }),
  describe: (row) => `task "${text(row.title, "untitled")}"`,
};

// Kysely cannot type queries over a table chosen at runtime, so the shared
// handlers below use an untyped view of the database.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyDb = import("kysely").Kysely<any>;
const anyDb = async () => (await getDb()) as unknown as AnyDb;
const tableOf = (resource: { table: SimpleTable }) => resource.table as string;
/** The audit helpers are typed against the real schema. */
const typed = (db: AnyDb) => db as unknown as import("kysely").Kysely<Database>;

/** The resource's table when its rows cost money and list payments; null for the rest (tasks). */
const paidTable = (resource: { table: SimpleTable }): PaidTable | null =>
  PAID_TABLES.find((table) => table === resource.table) ?? null;

/** A row as the API returns it, with its payments when it can have any. */
function shapeRow(
  resource: Pick<SimpleResource, "table" | "toApi">,
  row: Record<string, unknown>,
  payments: PaymentLookup | null,
) {
  const shaped: Record<string, unknown> = resource.toApi ? resource.toApi(row) : { ...row };
  const table = paidTable(resource);
  if (table && payments) {
    delete shaped.amount_paid; // What was paid before payments had rows of their own.
    shaped.payments = payments(table, Number(row.id));
  }
  return shaped;
}

/** One row as the API returns it. */
async function shape(
  db: Kysely<Database>,
  resource: Pick<SimpleResource, "table" | "toApi">,
  row: Record<string, unknown>,
) {
  const table = paidTable(resource);
  if (!table) return shapeRow(resource, row, null);
  const [filled] = await fillItemRates(db, table, [row]);
  return shapeRow(resource, filled, await loadPayments(db, { table, id: Number(row.id) }));
}

/** The history references of what an item holds: its payments and receipts. */
async function paidRefs(db: Kysely<Database>, table: PaidTable, id: number) {
  return [...(await paymentRefs(db, table, id)), ...(await attachmentRefs(db, table, id))];
}

/** Refuses new payments for an item that has no price. */
function checkPriced(table: PaidTable | null, item: Record<string, unknown>, payments: PaymentInput[]) {
  if (table && addsUnpricedPayment(table, item, payments)) throw new HttpError(422, PRICE_NEEDED);
}

/** Splits a request body into the row's own columns, its payments (undefined: left as they are) and the days of its rates. */
function splitBody(body: Record<string, unknown>): {
  values: Record<string, unknown>;
  payments?: PaymentInput[];
  rateDays: ChosenDays;
} {
  const { payments, rate_on, rest_rate_on, ...values } = body;
  return {
    values,
    payments: payments as PaymentInput[] | undefined,
    rateDays: { rate_on, rest_rate_on } as ChosenDays,
  };
}

async function findById<T extends SimpleTable>(db: AnyDb, resource: SimpleResource<T>, id: number) {
  const row = await db.selectFrom(tableOf(resource)).selectAll().where("id", "=", id).executeTakeFirst();
  if (!row) throw notFound(resource.label);
  return row as Record<string, unknown>;
}

/**
 * One page of a resource's records, shaped for the API, oldest first. A
 * caller listing several resources loads the payments once and passes them.
 */
export async function listResource<T extends SimpleTable>(
  db: Kysely<Database>,
  resource: SimpleResource<T>,
  offset: number,
  limit: number,
  payments: Promise<PaymentLookup> | null = paidTable(resource) && loadPayments(db),
) {
  const [stored, lookup] = await Promise.all([
    (db as unknown as AnyDb)
      .selectFrom(tableOf(resource))
      .selectAll()
      .orderBy("id")
      .offset(offset)
      .limit(limit)
      .execute(),
    payments,
  ]);
  const table = paidTable(resource);
  const rows = table ? await fillItemRates(db, table, stored) : stored;
  return rows.map((row) => shapeRow(resource, row, lookup));
}

/** Handlers for `/api/v1/<resource>`: list (GET) and create (POST). */
export function collectionRoutes<T extends SimpleTable>(resource: SimpleResource<T>) {
  return {
    GET: (request: Request) =>
      respond(async () => {
        const { offset, limit } = parsePagination(request);
        return listResource(await getDb(), resource, offset, limit);
      }),
    POST: (request: Request) =>
      respond(async () => {
        const {
          values: entered,
          payments = [],
          rateDays,
        } = splitBody(definedFields(await readJson(request, resource.createSchema)));
        const table = paidTable(resource);
        checkPriced(table, entered, payments);
        const db = await anyDb();
        const rates = await ratesForPayments(typed(db), payments);
        const values = { ...entered, ...rateChanges(await ratesForItem(typed(db), rateDays)) };
        return db.transaction().execute((trx) =>
          audited(typed(trx), { action: "create", entity: resource.table, refs: [] }, async () => {
            const row = await trx.insertInto(tableOf(resource)).values(values).returningAll().executeTakeFirstOrThrow();
            const id = Number(row.id);
            const added = table ? await replacePayments(typed(trx), table, id, payments, rates) : [];
            return {
              result: await shape(typed(trx), resource, row),
              summary: `Added ${resource.describe(row)}`,
              entityId: id,
              created: [{ table: resource.table, id }, ...added],
            };
          }),
        );
      }),
  };
}

/** Handlers for `/api/v1/<resource>/{id}`: read, partial update, delete. */
export function itemRoutes<T extends SimpleTable>(resource: SimpleResource<T>) {
  return {
    GET: (_request: Request, { params }: RouteParams<"id">) =>
      respond(async () => {
        const db = await anyDb();
        return shape(typed(db), resource, await findById(db, resource, parseId((await params).id)));
      }),
    PATCH: (request: Request, { params }: RouteParams<"id">) =>
      respond(async () => {
        const id = parseId((await params).id);
        const {
          values: entered,
          payments,
          rateDays,
        } = splitBody(definedFields(await readJson(request, resource.updateSchema)));
        const db = await anyDb();
        const rates = await ratesForPayments(typed(db), payments ?? []);
        const chosenRates = await ratesForItem(typed(db), rateDays);
        const table = paidTable(resource);
        return db.transaction().execute(async (trx) => {
          const existing = await findById(trx, resource, id);
          const changes: Record<string, unknown> = { ...entered, ...rateChanges(chosenRates, existing) };
          const changed = Object.keys(changes).length > 0;
          if (!changed && !payments) return shape(typed(trx), resource, existing);
          await resource.checkUpdate?.(typed(trx), existing, changes);
          checkPriced(table, { ...existing, ...changes }, payments ?? []);
          const refs = [
            { table: resource.table, id },
            ...(table && payments ? await paidRefs(typed(trx), table, id) : []),
          ];
          return audited(typed(trx), { action: "update", entity: resource.table, refs }, async () => {
            const row = changed
              ? await trx
                  .updateTable(tableOf(resource))
                  .set(changes)
                  .where("id", "=", id)
                  .returningAll()
                  .executeTakeFirstOrThrow()
              : existing;
            const created = table && payments ? await replacePayments(typed(trx), table, id, payments, rates) : [];
            return {
              result: await shape(typed(trx), resource, row),
              summary: `Edited ${resource.describe(row)}`,
              created,
            };
          });
        });
      }),
    DELETE: (_request: Request, { params }: RouteParams<"id">) =>
      respond(async () => {
        const id = parseId((await params).id);
        const db = await anyDb();
        return db.transaction().execute(async (trx) => {
          const existing = await findById(trx, resource, id);
          const table = paidTable(resource);
          const refs = [{ table: resource.table, id }, ...(table ? await paidRefs(typed(trx), table, id) : [])];
          return audited(typed(trx), { action: "delete", entity: resource.table, refs }, async () => {
            if (table) {
              await detachFiles(typed(trx), table, id);
              await replacePayments(typed(trx), table, id, [], new Map());
            }
            await trx.deleteFrom(tableOf(resource)).where("id", "=", id).execute();
            return { result: { ok: true }, summary: `Deleted ${resource.describe(existing)}` };
          });
        });
      }),
  };
}

/** Handler for `/api/v1/<resource>/by-type/{type}`. */
export function byTypeRoute<T extends SimpleTable>(resource: SimpleResource<T>) {
  const filter = resource.filter;
  if (!filter) throw new Error(`${tableOf(resource)} has no type filter`);
  return {
    GET: (request: Request, { params }: RouteParams<"type">) =>
      respond(async () => {
        const value = parseEnum((await params).type, filter.values, filter.label);
        const { offset, limit } = parsePagination(request);
        const db = await anyDb();
        const stored = await db
          .selectFrom(tableOf(resource))
          .selectAll()
          .where(db.dynamic.ref(filter.column), "=", value)
          .orderBy("id")
          .offset(offset)
          .limit(limit)
          .execute();
        const table = paidTable(resource);
        const rows = table ? await fillItemRates(typed(db), table, stored) : stored;
        const payments = table && (await loadPayments(typed(db)));
        return rows.map((row) => shapeRow(resource, row, payments));
      }),
  };
}
