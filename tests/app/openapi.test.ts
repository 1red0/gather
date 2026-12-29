/**
 * The OpenAPI definition (docs/openapi.json) covers the whole API and is the
 * one the code makes. That the routes answer as it says is checked wherever a
 * test calls one (call() in tests/support/api.ts).
 */
import { OpenApiGenerator } from "next-openapi-gen";
import { describe, expect, it } from "vitest";
import { z } from "zod";

import * as healthRoute from "@/app/api/health/route";
import { SESSION_COOKIE } from "@/server/auth/cookie";
import { accountDeletionSchema } from "@/server/auth/schemas";
import { itemAt } from "@/shared/item-at";

import config from "../../openapi-gen.config.mjs";
import { allRoutes, checkAnswer, definition } from "../support/api-definition";

const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"];
/** The package's own types don't say what a generator can do. */
interface Generator {
  generate(): object;
  getDiagnostics(): Array<{ code: string; message: string; metadata?: { direction?: string } }>;
}
/** Left out on purpose (`ignoreRoutes`). */
const UNDOCUMENTED = ["POST /api/monitoring"];
/** Writing the definition reads every route: seconds of work, and more on a busy machine that counts coverage. */
const WRITING_TIME = 30_000;

describe("the OpenAPI definition", () => {
  it("has every route of the API, and no other", async () => {
    const routes = await allRoutes();
    const real = [...routes].flatMap(([address, handlers]) =>
      METHODS.filter((method) => method in handlers).map((method) => `${method} ${address}`),
    );
    const described = Object.entries(definition.paths).flatMap(([address, methods]) =>
      Object.keys(methods).map((method) => `${method.toUpperCase()} ${address}`),
    );
    expect([...described, ...UNDOCUMENTED].sort()).toEqual(real.sort());
  });

  it(
    "is up to date in docs/openapi.json (`pnpm api:definition` writes it), and every comment could be read",
    () => {
      const generator = new OpenApiGenerator({ config }) as unknown as Generator;
      expect(definition).toEqual(JSON.parse(JSON.stringify(generator.generate())));
      // What a request turns into (its "output") can't always be described, and isn't used.
      const problems = generator
        .getDiagnostics()
        .filter(
          ({ code, metadata }) => !(code === "standard-schema-conversion-failed" && metadata?.direction === "output"),
        );
      expect(problems).toEqual([]);
    },
    WRITING_TIME,
  );

  it("points only at what it holds", () => {
    const pointers = [...JSON.stringify(definition).matchAll(/"\$ref":"#\/([^"]+)"/g)].map((match) => itemAt(match, 1));
    const missing = pointers.filter(
      (pointer) =>
        pointer
          .split("/")
          .reduce<unknown>((part, key) => (part as Record<string, unknown> | undefined)?.[key], definition) ===
        undefined,
    );
    expect(missing).toEqual([]);
  });

  it("gives every operation a name of its own", () => {
    const ids = Object.values(definition.paths).flatMap((methods) =>
      Object.values(methods).map(({ operationId }) => operationId),
    );
    expect(ids.filter((id, index) => ids.indexOf(id) !== index)).toEqual([]);
  });

  it("describes the body that deletes an account, written out as the generator reads no @body on DELETE", () => {
    const { $schema, ...schema } = z.toJSONSchema(accountDeletionSchema, { io: "input" });
    expect($schema).toBeDefined();
    expect(definition.paths["/api/auth/account"]?.delete?.requestBody?.content["application/json"]?.schema).toEqual(
      schema,
    );
  });

  it("names the session cookie the server sets", () => {
    expect(definition.components.securitySchemes.session.name).toBe(`__Host-${SESSION_COOKIE}`);
  });

  it("is held against what the routes answer", async () => {
    await checkAnswer(healthRoute.GET, 200, { ok: true, database: "sqlite" });
    await expect(checkAnswer(healthRoute.GET, 200, { ok: true, database: "sqlite", version: 1 })).rejects.toThrow(
      "Unrecognized key",
    );
    await expect(checkAnswer(healthRoute.GET, 418, {})).rejects.toThrow("answered 418");
  });
});
