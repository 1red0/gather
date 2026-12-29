/** Cookies "held by the browser" during a test; see the next/headers mock in setup.ts. */
export const cookieJar = new Map<string, string>();

/** The headers of the request being answered; see the next/headers mock in setup.ts. */
export const sentHeaders = { current: new Headers() };

type Handler = (request: Request, context: { params: Promise<Record<string, string>> }) => Promise<Response>;
export type Routes = Partial<Record<"GET" | "POST" | "PUT" | "PATCH" | "DELETE", Handler>>;

/** Calls a route handler as if through HTTP and returns status and JSON body. The answer must be one the OpenAPI definition describes. */
export async function call(
  routes: Routes,
  method: keyof Routes,
  options: { body?: unknown; params?: Record<string, string>; query?: string; headers?: Record<string, string> } = {},
) {
  const handler = routes[method];
  if (!handler) throw new Error(`No ${method} handler`);
  const request = new Request(`http://test.local/api${options.query ? `?${options.query}` : ""}`, {
    method,
    headers: { "content-type": "application/json", ...options.headers },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  sentHeaders.current = request.headers;
  const response = await handler(request, { params: Promise.resolve(options.params ?? {}) });
  const isJson = response.headers.get("content-type")?.includes("json") ?? true;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const body = (isJson ? await response.json() : await response.text()) as any;
  // Not at the top: it loads the app, which needs the mocks setup.ts makes with this file.
  const { checkAnswer } = await import("./api-definition");
  await checkAnswer(handler, response.status, body);
  return { status: response.status, body };
}

export const TEST_USER = { username: "tester", password: "a long test password" };

/** Creates the test user and signs in, so the cookie jar holds a session. */
export async function signIn() {
  const { getDb } = await import("@/lib/db");
  const { createUser } = await import("@/lib/auth/users");
  await createUser(await getDb(), TEST_USER.username, TEST_USER.password);
  const login = await import("@/app/api/auth/login/route");
  const result = await call(login as Routes, "POST", { body: TEST_USER });
  if (result.status !== 200) throw new Error(`Sign-in failed: ${JSON.stringify(result.body)}`);
}

/** The master account every test starts with; it can't sign in (see setup.ts). */
export const MASTER_USERNAME = "master";

/** The wedding every test starts with, like the one a migrated database has (see setup.ts). */
export const TEST_EVENT_ID = 1;

/** A second wedding, with an account of its own that is its admin; returns the wedding's id. */
export async function addWedding(name: string, username: string): Promise<number> {
  const { getDb } = await import("@/lib/db");
  const { createUser } = await import("@/lib/auth/users");
  const db = await getDb();
  const { id } = await db
    .insertInto("events")
    .values({ name, created_by: null, created_at: Date.now() })
    .returning("id")
    .executeTakeFirstOrThrow();
  await createUser(db, username, TEST_USER.password, "admin", id);
  return id;
}

/** Signs in as someone else; the cookie jar holds their session from here on. */
export async function signInAs(username: string, password = TEST_USER.password) {
  cookieJar.clear();
  const login = await import("@/app/api/auth/login/route");
  const result = await call(login as Routes, "POST", { body: { username, password } });
  if (result.status !== 200) throw new Error(`Sign-in failed: ${JSON.stringify(result.body)}`);
  return result.body;
}
