import type { z } from "zod";

import { getDb, type Database } from "@/lib/db";
import {
  ATTIRE_TYPES,
  DECORATION_TYPES,
  ENTERTAINMENT_TYPES,
  PHOTO_VIDEO_TYPES,
} from "@/lib/domain/enums";
import {
  attireCreateSchema,
  attireUpdateSchema,
  decorationCreateSchema,
  decorationUpdateSchema,
  entertainmentCreateSchema,
  entertainmentUpdateSchema,
  photoVideoCreateSchema,
  photoVideoUpdateSchema,
  venueCreateSchema,
  venueUpdateSchema,
} from "@/lib/domain/schemas";
import {
  definedFields,
  notFound,
  parseEnum,
  parseId,
  parsePagination,
  readJson,
  respond,
  type RouteParams,
} from "@/lib/http";

type SimpleTable = "venues" | "attires" | "decorations" | "entertainments" | "photo_videos";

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
}

export const venuesResource: SimpleResource<"venues"> = {
  table: "venues",
  label: "Venue",
  createSchema: venueCreateSchema,
  updateSchema: venueUpdateSchema,
};

export const attiresResource: SimpleResource<"attires"> = {
  table: "attires",
  label: "Attire",
  createSchema: attireCreateSchema,
  updateSchema: attireUpdateSchema,
  filter: { column: "attire_type", values: ATTIRE_TYPES, label: "attire_type" },
};

export const decorationsResource: SimpleResource<"decorations"> = {
  table: "decorations",
  label: "Decoration",
  createSchema: decorationCreateSchema,
  updateSchema: decorationUpdateSchema,
  filter: { column: "decoration_type", values: DECORATION_TYPES, label: "decoration_type" },
};

export const entertainmentsResource: SimpleResource<"entertainments"> = {
  table: "entertainments",
  label: "Entertainment",
  createSchema: entertainmentCreateSchema,
  updateSchema: entertainmentUpdateSchema,
  filter: { column: "type", values: ENTERTAINMENT_TYPES, label: "entertainment_type" },
};

export const photoVideosResource: SimpleResource<"photo_videos"> = {
  table: "photo_videos",
  label: "Photo/video service",
  createSchema: photoVideoCreateSchema,
  updateSchema: photoVideoUpdateSchema,
  filter: { column: "type", values: PHOTO_VIDEO_TYPES, label: "photo_video_type" },
};

// Kysely cannot type queries over a table chosen at runtime, so the shared
// handlers below use an untyped view of the database.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyDb = import("kysely").Kysely<any>;
const anyDb = async () => (await getDb()) as unknown as AnyDb;
const tableOf = (resource: { table: SimpleTable }) => resource.table as string;

async function findById<T extends SimpleTable>(resource: SimpleResource<T>, id: number) {
  const db = await anyDb();
  const row = await db.selectFrom(tableOf(resource)).selectAll().where("id", "=", id).executeTakeFirst();
  if (!row) throw notFound(resource.label);
  return row;
}

/** Handlers for `/api/v1/<resource>`: list (GET) and create (POST). */
export function collectionRoutes<T extends SimpleTable>(resource: SimpleResource<T>) {
  return {
    GET: (request: Request) =>
      respond(async () => {
        const { offset, limit } = parsePagination(request);
        const db = await anyDb();
        return db.selectFrom(tableOf(resource)).selectAll().orderBy("id").offset(offset).limit(limit).execute();
      }),
    POST: (request: Request) =>
      respond(async () => {
        const values = await readJson(request, resource.createSchema);
        const db = await anyDb();
        return db.insertInto(tableOf(resource)).values(values).returningAll().executeTakeFirstOrThrow();
      }),
  };
}

/** Handlers for `/api/v1/<resource>/{id}`: read, partial update, delete. */
export function itemRoutes<T extends SimpleTable>(resource: SimpleResource<T>) {
  return {
    GET: (_request: Request, { params }: RouteParams<"id">) =>
      respond(async () => findById(resource, parseId((await params).id))),
    PATCH: (request: Request, { params }: RouteParams<"id">) =>
      respond(async () => {
        const id = parseId((await params).id);
        await findById(resource, id);
        const changes = definedFields(await readJson(request, resource.updateSchema));
        if (Object.keys(changes).length === 0) return findById(resource, id);
        const db = await anyDb();
        return db.updateTable(tableOf(resource)).set(changes).where("id", "=", id).returningAll().executeTakeFirstOrThrow();
      }),
    DELETE: (_request: Request, { params }: RouteParams<"id">) =>
      respond(async () => {
        const id = parseId((await params).id);
        await findById(resource, id);
        const db = await anyDb();
        await db.deleteFrom(tableOf(resource)).where("id", "=", id).execute();
        return { ok: true };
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
        return db
          .selectFrom(tableOf(resource))
          .selectAll()
          .where(filter.column as string, "=", value)
          .orderBy("id")
          .offset(offset)
          .limit(limit)
          .execute();
      }),
  };
}
