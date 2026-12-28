/**
 * The OpenAPI definition (docs/openapi.json) covers the whole API and is the
 * one the code makes. That the routes answer as it says is checked wherever a
 * test calls one (call() in helpers.ts).
 */
import fs from "node:fs";

import { describe, expect, it } from "vitest";

import * as healthRoute from "@/app/api/health/route";
import { SESSION_COOKIE } from "@/lib/auth/cookie";
import { apiDefinition } from "@/lib/openapi/document";
import { OPERATIONS, UNDOCUMENTED } from "@/lib/openapi/operations";

import { allRoutes, checkAnswer } from "./api-definition";

const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"];

describe("the OpenAPI definition", () => {
  it("has every route of the API, and no other", async () => {
    const routes = await allRoutes();
    const real = [...routes].flatMap(([address, handlers]) => METHODS.filter((method) => method in handlers).map((method) => `${method} ${address}`));
    expect([...Object.keys(OPERATIONS), ...UNDOCUMENTED].sort()).toEqual(real.sort());
  });

  it("is up to date in docs/openapi.json (`pnpm api:definition` writes it)", () => {
    expect(JSON.parse(fs.readFileSync("docs/openapi.json", "utf8"))).toEqual(apiDefinition());
  });

  it("gives every operation a name of its own", () => {
    const ids = Object.values(OPERATIONS).map(({ id }) => id);
    expect(ids.filter((id, index) => ids.indexOf(id) !== index)).toEqual([]);
  });

  it("names the session cookie the server sets", () => {
    const { components } = apiDefinition() as { components: { securitySchemes: { session: { name: string } } } };
    expect(components.securitySchemes.session.name).toBe(`__Host-${SESSION_COOKIE}`);
  });

  it("is held against what the routes answer", async () => {
    await checkAnswer(healthRoute.GET, 200, { ok: true, database: "sqlite" });
    await expect(checkAnswer(healthRoute.GET, 200, { ok: true, database: "sqlite", version: 1 })).rejects.toThrow("Unrecognized key");
    await expect(checkAnswer(healthRoute.GET, 418, {})).rejects.toThrow("answered 418");
  });
});
