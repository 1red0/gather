/** What browsers report about errors and speed, and what is dropped from it. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { received, sent, reportToMadeUpGrafana } from "../support/grafana";
import { sentJson } from "../support/requests";
import { itemAt } from "@/shared/item-at";

type Json = Record<string, unknown>;

reportToMadeUpGrafana();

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
    expect(itemAt(sent, 0).init.headers).toEqual({ "Content-Type": "application/json", "x-faro-session-id": VISIT });
    const page = "http://test.local/rsvp/:id";
    expect(sentJson(itemAt(sent, 0).init)).toMatchObject({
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
    expect(sentJson(itemAt(sent, 0).init).events).toMatchObject([{ name: "session_start" }]);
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
