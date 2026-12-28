import { z } from "zod";

import { apiDefinition } from "@/lib/openapi/document";
import { OPERATIONS } from "@/lib/openapi/operations";

import type { Routes } from "./helpers";

/** Every route file there is, by its address as the OpenAPI definition writes it: `/api/v1/guests/{id}`. */
export async function allRoutes(): Promise<Map<string, Routes>> {
  const sources = import.meta.glob<Routes>("../src/app/api/**/route.ts");
  const loaded = Object.entries(sources).map(async ([file, load]) => {
    const address = file.replace("../src/app", "").replace("/route.ts", "").replaceAll("[", "{").replaceAll("]", "}");
    return [address, await load()] as const;
  });
  return new Map(await Promise.all(loaded));
}

/** The operation each handler answers, as "GET /api/v1/guests". */
let operationOf: Promise<Map<unknown, string>> | undefined;
async function loadOperations() {
  const routes = await allRoutes();
  return new Map([...routes].flatMap(([address, handlers]) => Object.entries(handlers).map(([method, handler]) => [handler as unknown, `${method} ${address}`] as const)));
}

const definition = apiDefinition() as { paths: Record<string, Record<string, { responses: object }>> };

/** Throws when a route answers with something the OpenAPI definition doesn't say it can. */
export async function checkAnswer(handler: unknown, status: number, body: unknown): Promise<void> {
  const key = (await (operationOf ??= loadOperations())).get(handler);
  const operation = key && OPERATIONS[key];
  if (!operation || status === 500) return;
  const [method, address] = key.split(" ");
  const update = "correct src/lib/openapi and run `pnpm api:definition`";
  if (!(status in definition.paths[address][method.toLowerCase()].responses)) {
    throw new Error(`${key} answered ${status} (${JSON.stringify(body)}), which the OpenAPI definition doesn't mention: ${update}`);
  }
  if (status !== 200 || !(operation.answer instanceof z.ZodType)) return;
  const result = operation.answer.safeParse(body);
  if (!result.success) throw new Error(`${key} doesn't answer as the OpenAPI definition says: ${update}\n${z.prettifyError(result.error)}`);
}
