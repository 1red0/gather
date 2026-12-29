/** What is sent to Grafana, and above all what isn't: names, emails, tokens and links. */
import fs from "node:fs";
import path from "node:path";

import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { getDb } from "@/server/db";
import { ROUTE_HEADER, routePattern } from "@/shared/domain/route-pattern";
import { respond } from "@/server/http";
import { reportError } from "@/server/monitoring";
import { scrubMessage, scrubStack } from "@/shared/monitoring/scrub";
import { proxy } from "@/proxy";

import { TEST_EVENT_ID, call, signIn } from "./helpers";

type Json = Record<string, unknown>;
let sent: Array<{ url: string; init: RequestInit }>;

/** Everything sent so far, as plain log lines and spans. */
function received() {
  const plain = (list: Array<{ key: string; value: Json }>) =>
    Object.fromEntries(list.map(({ key, value }) => [key, Object.values(value)[0]]));
  const bodies = sent.map(({ init }) => JSON.parse(String(init.body)));
  return {
    lines: bodies
      .flatMap((body) => body.resourceLogs?.[0].scopeLogs[0].logRecords ?? [])
      .map((line) => ({ ...line, text: line.body.stringValue, attributes: plain(line.attributes) })),
    spans: bodies
      .flatMap((body) => body.resourceSpans?.[0].scopeSpans[0].spans ?? [])
      .map((span) => ({ ...span, attributes: plain(span.attributes) })),
    raw: sent.map(({ init }) => String(init.body)).join("\n"),
  };
}

beforeEach(() => {
  sent = [];
  vi.stubEnv("GRAFANA_OTLP_ENDPOINT", "https://otlp.test/otlp/");
  vi.stubEnv("GRAFANA_OTLP_USER", "42");
  vi.stubEnv("GRAFANA_OTLP_TOKEN", "secret");
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    sent.push({ url, init });
    return new Response("{}");
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("address patterns", () => {
  it("know every fixed part of the app's addresses, and hide the rest", () => {
    const app = path.join(process.cwd(), "src/app");
    const files = fs
      .readdirSync(app, { recursive: true, encoding: "utf8" })
      .filter((file) => /(^|[/\\])(route\.ts|page\.tsx)$/.test(file));
    expect(files.length).toBeGreaterThan(80);
    for (const file of files) {
      const parts = path
        .dirname(file)
        .split(path.sep)
        .filter((part) => part !== "." && !part.startsWith("("));
      const address = `/${parts.map((part) => (part.startsWith("[") ? "Ana%20Popescu" : part)).join("/")}`;
      expect(routePattern(address), file).toBe(
        `/${parts.map((part) => (part.startsWith("[") ? ":id" : part)).join("/")}`,
      );
    }
    expect(routePattern("/rsvp/k3Jx_secret?x=ana@example.com#top")).toBe("/rsvp/:id");
    expect(routePattern("/wp-admin/ana")).toBe("/:id/:id");
  });

  it("reach the route through the proxy, whatever the browser claims", () => {
    const response = proxy(
      new NextRequest("http://test.local/api/rsvp/k3Jx_secret", { headers: { [ROUTE_HEADER]: "GET /ana" } }),
    );
    expect(response.headers.get(`x-middleware-request-${ROUTE_HEADER}`)).toBe("GET /api/rsvp/:id");
  });
});

describe("scrubbing", () => {
  it("takes personal data out of messages and keeps what explains the error", () => {
    expect(scrubMessage('invalid input syntax for type integer: "Ana Popescu"')).toBe(
      'invalid input syntax for type integer: "…"',
    );
    expect(scrubMessage("Unexpected token 'A', \"Ana's list\" is not valid JSON")).not.toContain("Ana");
    expect(scrubMessage('column "seats" of relation "tables" does not exist')).toBe(
      'column "seats" of relation "tables" does not exist',
    );
    expect(scrubMessage("Cannot read properties of undefined (reading 'name')")).toBe(
      "Cannot read properties of undefined (reading 'name')",
    );
    expect(scrubMessage("Can't write to ana@example.com or +40 722 123 456")).toBe(
      "Can't write to <email> or <number>",
    );
    expect(scrubMessage("GET https://gather.example/rsvp/k3Jx_secret?a=1 failed")).toBe("GET /rsvp/:id failed");
    expect(scrubMessage("bad token k3JxAbCdEfGhIjKlMnOpQrStUv")).toBe("bad token <token>");
  });

  it("keeps only the places from a stack", () => {
    const stack = [
      "Error: Ana Popescu is already seated",
      "    at seat (https://gather.example/_next/static/chunks/a1b2.js?dpl=x:1:234)",
      "onclick@https://gather.example/rsvp/k3Jx_secret:10:5",
      "    at save (/var/task/.next/server/chunks/9.js:12:7)",
    ].join("\n");
    expect(scrubStack(stack)).toBe(
      [
        "at seat (/_next/static/chunks/a1b2.js:1:234)",
        "onclick@/rsvp/:id:10:5",
        "at save (/var/task/.next/server/chunks/9.js:12:7)",
      ].join("\n"),
    );
  });
});

describe("requests", () => {
  it("are sent with their queries, without the values", async () => {
    await signIn();
    sent = [];
    const guests = await import("@/app/api/v1/guests/route");
    const created = await call(guests, "POST", {
      body: { name: "Ana Popescu", side: "bride", type: "friend", phone: "0722123456" },
      headers: { [ROUTE_HEADER]: "POST /api/v1/guests" },
    });

    expect(sent.map(({ url }) => url).sort()).toEqual([
      "https://otlp.test/otlp/v1/logs",
      "https://otlp.test/otlp/v1/traces",
    ]);
    expect(new Headers(sent[0].init.headers).get("authorization")).toBe(`Basic ${btoa("42:secret")}`);
    const { lines, spans, raw } = received();
    expect(lines).toHaveLength(1);
    expect(lines[0].attributes).toMatchObject({
      kind: "request",
      method: "POST",
      route: "/api/v1/guests",
      status: String(created.status),
      wedding: String(TEST_EVENT_ID),
    });
    const [request, ...queries] = spans;
    expect(request).toMatchObject({ name: "POST /api/v1/guests", kind: 2, traceId: lines[0].traceId });
    expect(queries.length).toBe(Number(lines[0].attributes.db_queries));
    expect(queries.every((query) => query.parentSpanId === request.spanId)).toBe(true);
    expect(queries.map((query) => query.name)).toContain("select sessions");
    for (const secret of ["Ana", "Popescu", "0722123456", "tester"]) expect(raw).not.toContain(secret);
  });

  it("that fail carry the error, and the answer is the same when Grafana is down", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const fail = () =>
      respond(async () => Promise.reject(Object.assign(new Error('bad value: "Ana Popescu"'), { code: "22P02" })), {
        public: true,
      });
    expect((await fail()).status).toBe(500);
    const { lines, spans, raw } = received();
    expect(lines.map((line) => [line.attributes.kind, line.severityText])).toEqual([
      ["request", "ERROR"],
      ["error", "ERROR"],
    ]);
    expect(lines[1]).toMatchObject({
      text: 'Request failed: Error: bad value: "…"',
      traceId: lines[0].traceId,
      attributes: { error_code: "22P02" },
    });
    expect(lines[1].attributes.stack).toContain("monitoring.test.ts");
    expect(spans[0].status).toEqual({ code: 2 });
    expect(raw).not.toContain("Popescu");

    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal("fetch", async () => Promise.reject(new Error("unreachable")));
    expect((await fail()).status).toBe(500);
    await vi.waitFor(() => expect(warn).toHaveBeenCalledOnce());
  });

  it("report errors of work that goes on after the answer", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    let later = Promise.resolve();
    await respond(
      async () => {
        later = new Promise((done) => setTimeout(done, 20)).then(() =>
          reportError("Could not tidy up", new Error("late")),
        );
        return {};
      },
      { public: true },
    );
    await later;
    expect(received().lines.map((line) => line.text)).toContain("Could not tidy up: Error: late");
  });

  it("send nothing when monitoring isn't set up", async () => {
    vi.stubEnv("GRAFANA_OTLP_TOKEN", "");
    await respond(async () => (await getDb()).selectFrom("events").select("id").execute(), { public: true });
    expect(sent).toEqual([]);
  });
});

describe("browser reports", () => {
  const VISIT = "0123456789abcdef";
  const IPHONE =
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1";
  const report = async (body: Json, headers: Record<string, string> = {}) => {
    const { POST } = await import("@/app/api/monitoring/route");
    return POST(
      new Request("http://test.local/api/monitoring", {
        method: "POST",
        body: JSON.stringify({ visit: VISIT, ...body }),
        headers: { "user-agent": IPHONE, ...headers },
      }),
    );
  };

  beforeEach(() => vi.stubEnv("GRAFANA_FARO_URL", "https://faro.test/collect/key"));

  it("pass on what happened in Faro's format, without what identifies someone", async () => {
    const load = {
      type: "navigate",
      dnsLookupTime: 0,
      tcpHandshakeTime: 0,
      requestTime: 80,
      responseTime: 5,
      domProcessingTime: 60,
      ttfb: 90,
      pageLoadTime: 400,
      duration: 410,
    };
    const response = await report(
      {
        page: "/rsvp/k3Jx_secret",
        view: { from: "/invite/k3Jx_other" },
        vitals: [{ name: "LCP", value: 1234.5, rating: "good" }],
        load,
        errors: [
          {
            name: "TypeError",
            message: 'no "Ana Popescu"',
            stack:
              "TypeError: Ana Popescu\n at a (https://x.example/_next/a.js:1:2)\nb@https://x.example/rsvp/k3Jx_secret:3:4",
          },
        ],
      },
      { "x-forwarded-for": "203.0.113.9", cookie: "session=k3Jx" },
    );
    expect(response.status).toBe(204);
    expect(sent.map(({ url }) => url)).toEqual(["https://faro.test/collect/key"]);
    expect(sent[0].init.headers).toEqual({ "Content-Type": "application/json", "x-faro-session-id": VISIT });
    const page = "http://test.local/rsvp/:id";
    expect(JSON.parse(String(sent[0].init.body))).toMatchObject({
      meta: {
        sdk: { version: "2.18.0" },
        app: { name: "gather-web" },
        session: { id: VISIT },
        page: { id: "/rsvp/:id", url: page },
        browser: { name: "Mobile Safari", version: "18", os: "iOS", mobile: true },
      },
      events: [
        { name: "faro.navigation", attributes: { fromUrl: "http://test.local/invite/:id", toUrl: page } },
        { name: "faro.performance.navigation", attributes: { name: page, type: "navigate", pageLoadTime: "400" } },
      ],
      measurements: [{ type: "web-vitals", values: { lcp: 1234.5 }, context: { rating: "good" } }],
      exceptions: [
        {
          type: "TypeError",
          value: 'no "…"',
          stacktrace: {
            frames: [
              { function: "a", filename: "/_next/a.js", lineno: 1, colno: 2 },
              { function: "b", filename: "/rsvp/:id", lineno: 3, colno: 4 },
            ],
          },
        },
      ],
    });
    expect(received().raw).not.toMatch(/Popescu|k3Jx|203\.0|AppleWebKit/);
  });

  it("start a visit with its first page, and leave out bots", async () => {
    await report({ page: "/guests", view: {} });
    await report(
      { page: "/guests", view: {} },
      { "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)" },
    );
    expect(sent).toHaveLength(1);
    expect(JSON.parse(String(sent[0].init.body)).events).toMatchObject([{ name: "session_start" }]);
  });

  it("go nowhere when Faro isn't set up", async () => {
    vi.stubEnv("GRAFANA_FARO_URL", "");
    expect((await report({ page: "/", view: {} })).status).toBe(204);
    expect(sent).toEqual([]);
  });

  it("are refused from other sites, when malformed, and in a flood", async () => {
    expect((await report({ page: "/" }, { "sec-fetch-site": "cross-site" })).status).toBe(403);
    expect((await report({ page: "/", note: "x" })).status).toBe(422);
    expect((await report({ page: "/", visit: "ana@example.com" })).status).toBe(422);
    const answers = [];
    for (let each = 0; each < 310; each++) answers.push((await report({ page: "/", view: {} })).status);
    expect(answers[0]).toBe(204);
    expect(answers.at(-1)).toBe(429);
  });
});
