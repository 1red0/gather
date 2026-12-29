/** Grafana, made up: it takes everything the app reports and shows it as plain log lines and spans. */
import { afterEach, beforeEach, vi } from "vitest";

import { sentJson, sentText } from "./requests";

type Json = Record<string, unknown>;

export const sent: Array<{ url: string; init: RequestInit }> = [];

const plain = (list: Array<{ key: string; value: Json }>) =>
  Object.fromEntries(list.map(({ key, value }) => [key, Object.values(value)[0]]));

/** Everything sent so far. */
export function received() {
  const bodies = sent.map(({ init }) => sentJson(init));
  return {
    lines: bodies
      .flatMap((body) => body.resourceLogs?.[0].scopeLogs[0].logRecords ?? [])
      .map((line) => ({ ...line, text: line.body.stringValue, attributes: plain(line.attributes) })),
    spans: bodies
      .flatMap((body) => body.resourceSpans?.[0].scopeSpans[0].spans ?? [])
      .map((span) => ({ ...span, attributes: plain(span.attributes) })),
    raw: sent.map(({ init }) => sentText(init)).join("\n"),
  };
}

/** Reports go to the made-up Grafana in every test of the file that calls this. */
export function reportToMadeUpGrafana() {
  beforeEach(() => {
    sent.length = 0;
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
}
