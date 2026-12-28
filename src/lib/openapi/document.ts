import { z } from "zod";

import { WEDDING_HEADER } from "@/lib/domain/weddings";

import * as answers from "./answers";
import { OPERATIONS, type Operation } from "./operations";

/*
 * The OpenAPI definition of the API, kept in docs/openapi.json. It is written
 * by `pnpm api:definition` (scripts/openapi.ts) and compared with the code by
 * tests/openapi.test.ts; the app itself doesn't use this folder or serve it.
 */

type Json = Record<string, unknown>;

const upperFirst = (name: string) => name[0].toUpperCase() + name.slice(1);
const isSchema = (value: unknown): value is z.ZodType => value instanceof z.ZodType;

// Each exported answer becomes a named schema: `guest` is `Guest`.
for (const [name, schema] of Object.entries(answers)) {
  if (isSchema(schema)) z.globalRegistry.add(schema, { ...z.globalRegistry.get(schema), id: upperFirst(name) });
}

/** Tidies what zod writes: the limits every whole number has say nothing, nor does the long pattern of a named format. Answers may get new fields, so they aren't closed. */
function tidy(schema: Json, io: "input" | "output"): void {
  if (schema.minimum === Number.MIN_SAFE_INTEGER) delete schema.minimum;
  if (schema.maximum === Number.MAX_SAFE_INTEGER) delete schema.maximum;
  if (schema.format !== undefined) delete schema.pattern;
  if (io === "output" && schema.additionalProperties === false) delete schema.additionalProperties;
}

/** A zod schema as JSON Schema; the named ones in it go to `shared` and are pointed at. */
function toJson(schema: z.ZodType, io: "input" | "output", shared: Json): Json {
  // Wrapped, as only a schema inside another one is replaced by its name.
  const converted = z.toJSONSchema(z.object({ wrapped: schema }), { io, override: ({ jsonSchema }) => tidy(jsonSchema as Json, io) });
  const { $defs = {}, properties } = JSON.parse(JSON.stringify(converted).replaceAll('"#/$defs/', '"#/components/schemas/')) as { $defs?: Record<string, Json>; properties: { wrapped: Json } };
  for (const [name, definition] of Object.entries($defs)) {
    delete definition.id;
    shared[name] = definition;
  }
  return properties.wrapped;
}

const JSON_TYPE = "application/json";

const errorResponse = (description: string): Json => ({ description, content: { [JSON_TYPE]: { schema: { $ref: "#/components/schemas/ErrorAnswer" } } } });

/** Why many operations can be refused, whatever they do. */
const COMMON_ERRORS = {
  SignedOut: "Nobody is signed in.",
  NoPassword: "They still have a temporary password: they have to choose their own first.",
  NoWedding: "They still have a temporary password, or are in no wedding.",
  NoChanges: "They still have a temporary password, are in no wedding, or may only view this one.",
  OtherWedding: `Another wedding is open than the one in \`${WEDDING_HEADER}\`.`,
  Invalid: "The request isn't valid: `detail` says what is wrong.",
};

/** Those that come with an operation's access, body and parameters, by status. */
function commonErrors(method: string, path: string, { access, body, query }: Operation): Map<string, keyof typeof COMMON_ERRORS> {
  const errors = new Map<string, keyof typeof COMMON_ERRORS>();
  if (access !== "public") errors.set("401", "SignedOut").set("403", "NoPassword");
  if (access === "wedding") errors.set("403", method === "get" ? "NoWedding" : "NoChanges").set("409", "OtherWedding");
  if (body || query || path.includes("{")) errors.set("422", "Invalid");
  return errors;
}

function success({ answer }: Operation, shared: Json): Json {
  if (answer === "redirect") return { 303: { description: "On to another page.", headers: { Location: { schema: { type: "string" } } } } };
  if (!isSchema(answer)) return { 200: { description: "The file.", content: Object.fromEntries(answer.file.map((type) => [type, {}])) } };
  return { 200: { description: "Done.", content: { [JSON_TYPE]: { schema: toJson(answer, "output", shared) } } } };
}

function responses(method: string, path: string, operation: Operation, shared: Json): Json {
  const errors: Json = {};
  const common = commonErrors(method, path, operation);
  for (const [status, name] of common) errors[status] = { $ref: `#/components/responses/${name}` };
  for (const [status, reason] of Object.entries(operation.errors ?? {})) {
    const name = common.get(status);
    errors[status] = errorResponse(name ? `${reason} Or: ${COMMON_ERRORS[name]}` : reason);
  }
  return { ...success(operation, shared), ...errors };
}

const ID = z.int().min(0);

function parameters(path: string, { params = {}, query, access }: Operation, shared: Json): Json[] {
  const inPath = [...path.matchAll(/\{(\w+)\}/g)].map(([, name]) => ({ name, in: "path", required: true, schema: toJson(params[name] ?? ID, "input", shared) }));
  const inQuery = Object.entries(query?.shape ?? {}).map(([name, schema]) => {
    const { description, ...rest } = toJson(schema as z.ZodType, "input", shared);
    return { name, in: "query", ...(description !== undefined && { description }), schema: rest };
  });
  return [...inPath, ...inQuery, ...(access === "wedding" ? [{ $ref: "#/components/parameters/OpenWedding" }] : [])];
}

function requestBody(body: NonNullable<Operation["body"]>, shared: Json): Json {
  const content = body === "file" ? { "application/octet-stream": {} } : { [JSON_TYPE]: { schema: toJson(body, "input", shared) } };
  return { required: true, content };
}

/** The whole definition, as an OpenAPI 3.1 document. */
export function apiDefinition(): Json {
  const shared: Json = {};
  toJson(answers.errorAnswer, "output", shared);
  const paths: Record<string, Json> = {};
  for (const [key, operation] of Object.entries(OPERATIONS)) {
    const [verb, path] = key.split(" ");
    const method = verb.toLowerCase();
    const { id, tag, summary, description, access, body } = operation;
    const given = parameters(path, operation, shared);
    paths[path] = {
      ...paths[path],
      [method]: {
        operationId: id,
        tags: [tag],
        summary,
        ...(description && { description }),
        ...(access === "public" && { security: [] }),
        ...(given.length > 0 && { parameters: given }),
        ...(body && { requestBody: requestBody(body, shared) }),
        responses: responses(method, path, operation, shared),
      },
    };
  }
  const inOrder = ([one]: [string, unknown], [other]: [string, unknown]) => (one < other ? -1 : 1);
  return {
    openapi: "3.1.0",
    info: {
      title: "Gather API",
      // The API's version, as in its paths. The app's changes with every release.
      version: "1",
      description:
        "The API of the Gather wedding planner. Sign in with `POST /api/auth/login`; the session cookie it sets goes with every other request. Planning data is always that of the wedding open in the session. Errors answer with `{ \"detail\": \"…\" }`, in English.\n\nWritten from the code by `pnpm api:definition`: don't edit it by hand.",
    },
    servers: [{ url: "{address}", description: "Where the app runs.", variables: { address: { default: "http://localhost:3000" } } }],
    security: [{ session: [] }],
    tags: [...new Set(Object.values(OPERATIONS).map(({ tag }) => tag))].map((name) => ({ name })),
    paths: Object.fromEntries(Object.entries(paths).sort(inOrder)),
    components: {
      securitySchemes: {
        session: { type: "apiKey", in: "cookie", name: "__Host-gather_session", description: "The session cookie. Over plain HTTP, in development, its name is `gather_session`." },
      },
      parameters: {
        OpenWedding: {
          name: WEDDING_HEADER,
          in: "header",
          description: "The id of the wedding the request is meant for: it is refused with 409 when another one is open.",
          schema: { type: "integer" },
        },
      },
      responses: Object.fromEntries(Object.entries(COMMON_ERRORS).map(([name, description]) => [name, errorResponse(description)])),
      schemas: Object.fromEntries(Object.entries(shared).sort(inOrder)),
    },
  };
}
