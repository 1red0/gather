import { getDb } from "@/server/db";
import { definedFields, parseEnum, parseId, parsePagination, readJson, respond, type RouteParams } from "@/server/http";

import { getRecord, listResource } from "./resource-rows";
import { createRecord, deleteRecord, updateRecord } from "./resource-writes";
import type { SimpleResource } from "./resources";

/** Handlers for `/api/v1/<resource>`: list (GET) and create (POST). */
export function collectionRoutes(resource: SimpleResource) {
  return {
    GET: (request: Request) => respond(async () => listResource(await getDb(), resource, parsePagination(request))),
    POST: (request: Request) =>
      respond(async () => createRecord(resource, definedFields(await readJson(request, resource.createSchema)))),
  };
}

/** Handlers for `/api/v1/<resource>/{id}`: read, partial update, delete. */
export function itemRoutes(resource: SimpleResource) {
  return {
    GET: (_request: Request, { params }: RouteParams<"id">) =>
      respond(async () => getRecord(await getDb(), resource, parseId((await params).id))),
    PATCH: (request: Request, { params }: RouteParams<"id">) =>
      respond(async () => {
        const id = parseId((await params).id);
        return updateRecord(resource, id, definedFields(await readJson(request, resource.updateSchema)));
      }),
    DELETE: (_request: Request, { params }: RouteParams<"id">) =>
      respond(async () => deleteRecord(resource, parseId((await params).id))),
  };
}

/** Handler for `/api/v1/<resource>/by-type/{type}`. */
export function byTypeRoute(resource: SimpleResource) {
  const { filter, table } = resource;
  if (!filter) throw new Error(`${table} has no type filter`);
  return {
    GET: (request: Request, { params }: RouteParams<"type">) =>
      respond(async () => {
        const value = parseEnum((await params).type, filter.values, filter.label);
        return listResource(await getDb(), resource, { ...parsePagination(request), type: value });
      }),
  };
}
