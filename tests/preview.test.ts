import { afterEach, describe, expect, it, vi } from "vitest";

import { markWhenReady, previewFrame } from "@/lib/client/preview";
import nextConfig from "../next.config";

afterEach(() => vi.unstubAllGlobals());

describe("a demo screen shown on the home page", () => {
  it("knows the frame it is in", () => {
    expect(previewFrame()).toBeNull();
    const frame = {};
    vi.stubGlobal("window", { frameElement: frame });
    expect(previewFrame()).toBe(frame);
  });

  it("shows only once its title and its data are there", () => {
    const page = { title: false, busy: true };
    let changed = () => {};
    const disconnect = vi.fn();
    vi.stubGlobal(
      "MutationObserver",
      class {
        constructor(callback: () => void) {
          changed = callback;
        }
        observe() {}
        disconnect = disconnect;
      },
    );
    const root = { dataset: {} as Record<string, string> };
    vi.stubGlobal("document", {
      documentElement: root,
      body: {},
      querySelector: (selector: string) => ((selector.includes("busy") ? page.busy : page.title) ? {} : null),
    });
    const frame = { setAttribute: vi.fn() };
    const stop = markWhenReady(frame as unknown as Element);
    expect(root.dataset).toHaveProperty("preview");
    page.title = true;
    changed();
    expect(frame.setAttribute).not.toHaveBeenCalled();
    page.busy = false;
    changed();
    expect(frame.setAttribute).toHaveBeenCalledWith("data-ready", "");
    stop();
    expect(disconnect).toHaveBeenCalled();
  });

  it("is the only page that may be framed, and only by this site", async () => {
    const rules = await nextConfig.headers!();
    const framing = (source: string) => {
      const headers = Object.fromEntries(
        rules.find((rule) => rule.source === source)!.headers.map(({ key, value }) => [key, value]),
      );
      return [headers["X-Frame-Options"], /frame-ancestors [^;]*/.exec(headers["Content-Security-Policy"])![0]];
    };
    expect(framing("/(.*)")).toEqual(["DENY", "frame-ancestors 'none'"]);
    expect(framing("/demo/:path*")).toEqual(["SAMEORIGIN", "frame-ancestors 'self'"]);
    expect(rules.filter((rule) => rule.headers.some(({ key }) => key === "X-Frame-Options"))).toHaveLength(2);
  });
});
