/** What is sent to Grafana, and above all what isn't: names, emails, tokens and links. */
import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { getDb } from "@/server/db";
import { ROUTE_HEADER, routePattern } from "@/shared/domain/route-pattern";
import { respond } from "@/server/http";
import { reportError } from "@/server/monitoring";
import { scrubMessage, scrubStack } from "@/shared/monitoring/scrub";
import { proxy } from "@/proxy";
import { itemAt } from "@/shared/item-at";
import { call } from "../support/api";
import { TEST_EVENT_ID, signIn } from "../support/accounts";
import { received, sent, reportToMadeUpGrafana } from "../support/grafana";

reportToMadeUpGrafana();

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
    sent.length = 0;
    const created = await call("guests", "POST", {
      body: { name: "Ana Popescu", side: "bride", type: "friend", phone: "0722123456" },
      headers: { [ROUTE_HEADER]: "POST /api/v1/guests" },
    });

    expect(sent.map(({ url }) => url).sort()).toEqual([
      "https://otlp.test/otlp/v1/logs",
      "https://otlp.test/otlp/v1/traces",
    ]);
    expect(new Headers(itemAt(sent, 0).init.headers).get("authorization")).toBe(`Basic ${btoa("42:secret")}`);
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
