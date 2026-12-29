/** Calls the API as a browser would, without a server in between. */
import { expect } from "vitest";

import { type RefusalCode, type RefusalValues, said } from "@/shared/domain/refusals";

import { routeNamed, type RouteName, type Routes } from "./routes";

/** Cookies "held by the browser" during a test; see the next/headers mock in setup.ts. */
export const cookieJar = new Map<string, string>();

/** The headers of the request being answered; see the next/headers mock in setup.ts. */
export const sentHeaders = { current: new Headers() };

export type Method = keyof Routes;
export interface CallOptions {
  body?: unknown;
  params?: Record<string, string>;
  query?: string;
  headers?: Record<string, string> | undefined;
}

/** Calls a route and returns its status and JSON body. The answer must be one the OpenAPI definition describes. */
export async function call(route: RouteName | Routes, method: Method, options: CallOptions = {}) {
  const handler = (typeof route === "string" ? await routeNamed(route) : route)[method];
  if (!handler) throw new Error(`No ${method} handler`);
  const request = new Request(`http://test.local/api${options.query ? `?${options.query}` : ""}`, {
    method,
    headers: { "content-type": "application/json", ...options.headers },
    ...(options.body !== undefined && { body: JSON.stringify(options.body) }),
  });
  sentHeaders.current = request.headers;
  const response = await handler(request, { params: Promise.resolve(options.params ?? {}) });
  const isJson = response.headers.get("content-type")?.includes("json") ?? true;

  const body = isJson ? await response.json() : await response.text();
  // Not at the top: it loads the app, which needs the mocks setup.ts makes with this file.
  const { checkAnswer } = await import("./api-definition");
  await checkAnswer(handler, response.status, body);
  return { status: response.status, body };
}

/** Calls a route that must say yes, and returns the body. */
export async function ok(route: RouteName, method: Method, options?: CallOptions) {
  const { status, body } = await call(route, method, options);
  expect(status, `${method} ${route}: ${JSON.stringify(body)}`).toBe(200);
  return body;
}

/** The body of an answer that refuses for one reason. */
export const refusedWith = (code: RefusalCode, values?: RefusalValues) => ({
  detail: said(code, values),
  refusals: [{ code, ...(values && { values }) }],
});

/** What call() needs for a route about one row. */
export const at = (id: number, body?: unknown): CallOptions => ({ params: { id: String(id) }, body });
