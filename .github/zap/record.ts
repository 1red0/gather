/**
 * Records the requests ZAP attacks (see .github/workflows/zap.yml): fills the
 * browser tests' fresh database with made-up things through the API, opens
 * every page like a person would, and writes it all to a HAR file.
 *
 * ZAP can't find most of the app by following links: the pages are empty until
 * their scripts call the API. A new page is opened without changing this
 * file; a new kind of thing the API stores needs a line in RESOURCES.
 *
 * Run it against the app started by hand, never against the real one:
 *   pnpm exec tsx .github/zap/record.ts <file.har>
 */
import fs from "node:fs";

import { chromium, type Page } from "@playwright/test";

import { MOCK_VENDORS, MOCK_VENUES, daysFromNow } from "../../e2e/mock-data";
import { E2E_MASTER, E2E_USER } from "../../e2e/user";

const BASE_URL = "http://localhost:3100";

/** Things of each kind to add; the first field is then changed too. */
const RESOURCES: Array<[endpoint: string, body: Record<string, unknown>]> = [
  ...MOCK_VENDORS,
  ["/api/v1/venues", MOCK_VENUES.restaurant],
  ["/api/v1/decorations", { decoration_type: "flowers", description: "Decor exemplu", price: 900 }],
  ["/api/v1/entertainments", { type: "music", description: "Formația exemplu", price: 3000 }],
  ["/api/v1/tables", { name: "Masa scanată", table_type: "guests" }],
  ["/api/v1/guests", { name: "Vlad Scanat", guest_type: "friend", guest_side: "bride", menu_type: "standard" }],
];

/** Calls the API from the open page: the HAR file only has what pages send. */
async function send(
  page: Page,
  method: "POST" | "PUT" | "PATCH" | "GET",
  path: string,
  data?: unknown,
): Promise<unknown> {
  const { ok, text } = await page.evaluate(
    async ({ method, path, body }) => {
      const response = await fetch(path, {
        method,
        ...(body !== undefined && { body, headers: { "Content-Type": "application/json" } }),
      });
      return { ok: response.ok, text: await response.text() };
    },
    { method, path, body: data === undefined ? undefined : JSON.stringify(data) },
  );
  if (!ok) throw new Error(`${method} ${path}: ${text}`);
  return JSON.parse(text);
}

async function visit(page: Page, path: string) {
  const response = await page.goto(path, { waitUntil: "networkidle" });
  if (!response?.ok()) throw new Error(`${path}: ${response?.status()}`);
}

/**
 * Keeps each request once: every page loads the same scripts and asks for the
 * same settings, and Next.js fetches pages ahead of time (`_rsc`).
 */
function dropRepeats(file: string) {
  const har = JSON.parse(fs.readFileSync(file, "utf8")) as {
    log: { entries: Array<{ request: { method: string; url: string } }> };
  };
  const seen = new Set<string>();
  har.log.entries = har.log.entries.filter(({ request: { method, url } }) => {
    const key = `${method} ${url}`;
    if (seen.has(key) || url.includes("_rsc=") || !url.startsWith(BASE_URL)) return false;
    seen.add(key);
    return true;
  });
  fs.writeFileSync(file, JSON.stringify(har));
  console.log(`Recorded ${har.log.entries.length} different requests.`);
}

async function main(file: string) {
  const browser = await chromium.launch(
    process.env.E2E_CHROMIUM_PATH ? { executablePath: process.env.E2E_CHROMIUM_PATH } : {},
  );
  try {
    // The app's service worker is kept out: Playwright waits forever for its requests when it writes the file.
    const options = { baseURL: BASE_URL, locale: "ro-RO", serviceWorkers: "block" as const };

    // The master account first, or the couple becomes it. Not recorded: an
    // attack with its rights could lock the couple out halfway.
    const master = await browser.newPage(options);
    await visit(master, "/privacy");
    await send(master, "POST", "/api/auth/login", E2E_MASTER);
    await master.close();

    const page = await browser.newPage({ ...options, recordHar: { path: file, content: "embed" } });
    for (const path of ["/login", "/sign-up", "/privacy"]) await visit(page, path);
    await send(page, "POST", "/api/auth/login", E2E_USER);

    const added: Record<string, number> = {};
    for (const [endpoint, body] of RESOURCES) {
      const { id } = (await send(page, "POST", endpoint, body)) as { id: number };
      await send(page, "PATCH", `${endpoint}/${id}`, Object.fromEntries(Object.entries(body).slice(0, 1)));
      added[endpoint] = id;
    }
    await send(page, "PUT", "/api/v1/event", {
      event_date: daysFromNow(200),
      event_time: "18:00",
      venue_id: added["/api/v1/venues"],
    });
    await send(page, "POST", "/api/v1/room/features", {
      kind: "entrance",
      label: "Ușa",
      x: 1,
      y: 1,
      width: 1,
      length: 1,
    });
    await send(page, "GET", "/api/v1/guests?offset=0&limit=10");
    await send(page, "GET", "/api/v1/guests/by-name/Vlad");
    const link = await send(page, "POST", `/api/v1/guests/${added["/api/v1/guests"]}/rsvp-link`);
    const { token } = link as { token: string };
    await send(page, "POST", `/api/rsvp/${token}`, { status: "yes", message: "Abia așteptăm!" });

    await visit(page, `/rsvp/${token}`);
    for (const entry of fs.readdirSync("src/app/(planner)", { withFileTypes: true })) {
      if (entry.isDirectory()) await visit(page, `/${entry.name}`);
    }
    await page.context().close(); // writes the file
  } finally {
    await browser.close();
  }
  dropRepeats(file);
}

main(process.argv[2] ?? "").catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
