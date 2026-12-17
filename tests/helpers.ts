/** Cookies "held by the browser" during a test; see the next/headers mock in setup.ts. */
export const cookieJar = new Map<string, string>();

type Handler = (request: Request, context: { params: Promise<Record<string, string>> }) => Promise<Response>;
export type Routes = Partial<Record<"GET" | "POST" | "PATCH" | "DELETE", Handler>>;

/** Calls a route handler as if through HTTP and returns status and JSON body. */
export async function call(
  routes: Routes,
  method: keyof Routes,
  options: { body?: unknown; params?: Record<string, string>; query?: string } = {},
) {
  const handler = routes[method];
  if (!handler) throw new Error(`No ${method} handler`);
  const request = new Request(`http://test.local/api${options.query ? `?${options.query}` : ""}`, {
    method,
    headers: { "content-type": "application/json" },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const response = await handler(request, { params: Promise.resolve(options.params ?? {}) });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { status: response.status, body: (await response.json()) as any };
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
