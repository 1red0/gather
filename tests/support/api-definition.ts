import fs from "node:fs";

import { z } from "zod";

import type { Routes } from "./routes";

interface SchemaRef {
  $ref?: string;
  type?: string;
  items?: SchemaRef;
}
interface Operation {
  operationId: string;
  requestBody?: { content: Record<string, { schema?: object }> };
  responses: Record<string, { content?: Record<string, { schema?: SchemaRef } | undefined> } | undefined>;
}
export interface Definition {
  paths: Record<string, Record<string, Operation>>;
  components: { securitySchemes: { session: { name: string } } };
}

/** The OpenAPI definition, as `pnpm api:definition` wrote it. */
export const definition = JSON.parse(fs.readFileSync("docs/openapi.json", "utf8")) as Definition;

/** Every route file there is, by its address as the OpenAPI definition writes it: `/api/v1/guests/{id}`. */
export async function allRoutes(): Promise<Map<string, Routes>> {
  const sources = import.meta.glob<Routes>("../../src/app/api/**/route.ts");
  const loaded = Object.entries(sources).map(async ([file, load]) => {
    const address = file
      .replace("../../src/app", "")
      .replace("/route.ts", "")
      .replaceAll("[", "{")
      .replaceAll("]", "}");
    return [address, await load()] as const;
  });
  return new Map(await Promise.all(loaded));
}

/** The method and address each handler answers. */
let operationOf: Promise<Map<unknown, readonly [method: string, address: string]>> | undefined;
async function loadOperations() {
  const routes = await allRoutes();
  return new Map(
    [...routes].flatMap(([address, handlers]) =>
      Object.entries(handlers).map(([method, handler]) => [handler as unknown, [method, address] as const] as const),
    ),
  );
}

/** Every answer the definition can name, from the files in src/server/openapi/answers. */
const answers = Object.assign(
  {},
  ...Object.values(import.meta.glob("../../src/server/openapi/answers/*.ts", { eager: true })),
) as Record<string, z.ZodType | undefined>;

/** The zod schema in src/server/openapi/answers behind what the definition says about an answer. */
function answerSchema(schema: SchemaRef): z.ZodType {
  if (schema.type === "array" && schema.items) return z.array(answerSchema(schema.items));
  const name = schema.$ref?.replace("#/components/schemas/", "") ?? "";
  const found = answers[name];
  if (!found) throw new Error(`An @response names "${name}", which src/server/openapi/answers doesn't have`);
  return found;
}

const UPDATE = "correct the comment above the route, or src/server/openapi/answers, and run `pnpm api:definition`";

/** The definition's addresses, where one may be missing. */
const described: Partial<Record<string, Partial<Record<string, Operation>>>> = definition.paths;

/** What the definition says about an answer; throws when it doesn't mention it. */
function describedAnswer(route: string, operation: Operation, status: number, body: unknown) {
  const response = operation.responses[status];
  if (response) return response.content?.["application/json"]?.schema;
  throw new Error(
    `${route} answered ${status} (${JSON.stringify(body)}), which the OpenAPI definition doesn't mention: ${UPDATE}`,
  );
}

/** Throws when a route answers with something the OpenAPI definition doesn't say it can. */
export async function checkAnswer(handler: unknown, status: number, body: unknown): Promise<void> {
  const route = (await (operationOf ??= loadOperations())).get(handler);
  if (!route || status === 500) return;
  const [method, address] = route;
  const operation = described[address]?.[method.toLowerCase()];
  if (!operation) return;
  const schema = describedAnswer(`${method} ${address}`, operation, status, body);
  if (status !== 200 || !schema) return;
  const result = answerSchema(schema).safeParse(body);
  if (result.success) return;
  throw new Error(
    `${method} ${address} doesn't answer as the OpenAPI definition says: ${UPDATE}\n${z.prettifyError(result.error)}`,
  );
}
