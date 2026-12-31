/**
 * The app as something to install: what its manifest says and which pages
 * offer it, and that its service worker saves nothing and leaves private links
 * alone.
 */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

import type { Metadata, MetadataRoute } from "next";
import { afterEach, describe, expect, it, vi } from "vitest";

import { GET as getManifest } from "@/app/manifest.webmanifest/route";
import { GET as getWorker } from "@/app/sw.js/route";
import { downloadFromApi, onFileSaved } from "@/shared/client/download";
import { fileNameOf, handOver, inIphoneApp, onFileReady } from "@/shared/client/installed";
import { downloadPdf } from "@/shared/pdf/files";
import { metadata as home } from "@/app/page";
import { metadata as login } from "@/app/login/page";
import { metadata as planner } from "@/app/(planner)/layout";
import { metadata as everyPage } from "@/app/layout";
import { metadata as demo } from "@/app/demo/layout";
import { metadata as rsvp } from "@/app/rsvp/[token]/page";
import { metadata as invite } from "@/app/invite/[token]/page";
import { itemAt } from "@/shared/item-at";

const root = path.resolve(import.meta.dirname, "../..");
afterEach(() => vi.unstubAllGlobals());

describe("the manifest", () => {
  it("opens the planner and has icons of the sizes it says", async () => {
    const response = getManifest();
    expect(response.headers.get("content-type")).toBe("application/manifest+json");
    const manifest = (await response.json()) as MetadataRoute.Manifest;
    expect(manifest).toMatchObject({ name: "Gather", start_url: "/dashboard", display: "standalone" });
    expect(manifest.icons!.map((icon) => icon.purpose)).toContain("maskable");
    for (const { src, sizes } of manifest.icons!) {
      const file = fs.readFileSync(path.join(root, "public", src));
      expect(`${file.readUInt32BE(16)}x${file.readUInt32BE(20)}`, src).toBe(sizes);
    }
  });

  it("is offered by the planner and the ways into it, never to guests or in the demo", () => {
    for (const page of [planner, home, login] as Metadata[]) expect(page.manifest).toBe("/manifest.webmanifest");
    for (const page of [everyPage, demo, rsvp, invite] as Metadata[]) expect(page.manifest).toBeUndefined();
  });
});

describe("the service worker", () => {
  interface Asked {
    mode?: string;
    method?: string;
    url: string;
  }
  /** Runs the script as a browser would; `ask` gives its answer to a request, or null when it leaves it to the browser. */
  async function worker(fetch: () => Promise<Response>) {
    const handlers = new Map<string, (event: unknown) => void>();
    const script = await getWorker().text();
    vm.runInNewContext(script, {
      self: { addEventListener: (type: string, handler: (event: unknown) => void) => handlers.set(type, handler) },
      fetch,
      Response,
      URL,
    });
    return async ({ url, mode = "navigate", method = "GET" }: Asked): Promise<Response | null> => {
      let answer: Promise<Response> | null = null;
      handlers.get("fetch")!({
        request: { url: `https://wedding.example.com${url}`, mode, method },
        respondWith: (given: Promise<Response>) => (answer = given),
      });
      return answer;
    };
  }
  const offline = () => Promise.reject(new TypeError("Failed to fetch"));

  it("passes on what the server says, and shows its own page without internet", async () => {
    const online = await worker(async () => new Response("from the server"));
    expect(await (await online({ url: "/guests" }))!.text()).toBe("from the server");

    const answer = (await (await worker(offline))({ url: "/guests" }))!;
    expect(answer.status).toBe(503);
    const html = await answer.text();
    expect(html).toContain("Fără conexiune");
    expect(html).toContain("No connection");
    // Nothing it would have to load.
    expect(html).not.toMatch(/\b(?:src|href)=|url\(/);
  });

  it("stays out of guests' and invite links, the API and everything that isn't a page", async () => {
    const ask = await worker(offline);
    for (const url of ["/rsvp/k3Jx", "/invite/k3Jx", "/api/v1/attachments/1/content"])
      expect(await ask({ url }), url).toBeNull();
    expect(await ask({ url: "/guests", mode: "cors" })).toBeNull();
    expect(await ask({ url: "/guests", method: "POST" })).toBeNull();
  });

  it("turns off preloading, which asks the server twice for a sign-in or a file", async () => {
    const handlers = new Map<string, (event: unknown) => void>();
    const navigationPreload = { enable: vi.fn(async () => {}), disable: vi.fn(async () => {}) };
    vm.runInNewContext(await getWorker().text(), {
      self: {
        addEventListener: (type: string, handler: (event: unknown) => void) => handlers.set(type, handler),
        registration: { navigationPreload },
      },
    });
    const waitUntil = vi.fn();
    handlers.get("activate")!({ waitUntil });
    expect(navigationPreload.enable).not.toHaveBeenCalled();
    // Browsers with an older worker still have it on.
    expect(navigationPreload.disable).toHaveBeenCalledOnce();
    expect(waitUntil).toHaveBeenCalledOnce();
  });

  it("saves nothing on the device", async () => {
    expect(await getWorker().text()).not.toMatch(/\bcaches\b|indexedDB/);
  });
});

describe("installing", () => {
  /** A browser that is or isn't showing the installed app, with the module as it loads there. */
  async function browser(userAgent: string, installed = false) {
    const window = Object.assign(new EventTarget(), { matchMedia: () => ({ matches: installed }) });
    vi.stubGlobal("window", window);
    vi.stubGlobal("navigator", { userAgent, maxTouchPoints: userAgent.includes("iPhone") ? 5 : 0 });
    vi.resetModules();
    return { window, ...(await import("@/shared/client/installed")) };
  }

  it("goes by the browser: a button where it offers one, its own steps elsewhere, nothing once installed", async () => {
    expect((await browser("Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X)")).wayToInstall()).toBe("iphone");
    expect((await browser("Mozilla/5.0 (X11; Linux x86_64) Chrome/140", true)).wayToInstall()).toBeNull();

    const { window, wayToInstall, askToInstall } = await browser("Mozilla/5.0 (X11; Linux x86_64) Chrome/140");
    expect(wayToInstall()).toBe("menu");
    const prompt = vi.fn(async () => {});
    const offer = Object.assign(new Event("beforeinstallprompt", { cancelable: true }), { prompt });
    window.dispatchEvent(offer);
    // No banner of the browser's own over the page.
    expect(offer.defaultPrevented).toBe(true);
    expect(wayToInstall()).toBe("button");
    await askToInstall();
    expect(prompt).toHaveBeenCalledOnce();
    // An offer works only once.
    expect(wayToInstall()).toBe("menu");
  });
});

describe("files on an iPhone's Home Screen", () => {
  const iphone = (share: () => Promise<void>, standalone = true) =>
    vi.stubGlobal("navigator", {
      userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X)",
      maxTouchPoints: 5,
      standalone,
      share,
    });
  const file = new File(["pdf"], "guests.pdf", { type: "application/pdf" });

  it("go through the share sheet only there", () => {
    vi.stubGlobal("window", new EventTarget());
    iphone(async () => {});
    expect(inIphoneApp()).toBe(true);
    iphone(async () => {}, false);
    expect(inIphoneApp()).toBe(false);
    vi.stubGlobal("navigator", { userAgent: "Mozilla/5.0 (Macintosh)", maxTouchPoints: 0, standalone: true });
    expect(inIphoneApp()).toBe(false);
  });

  it("wait for another tap when the phone asks for one, and not when the sheet was closed", async () => {
    vi.stubGlobal("window", new EventTarget());
    const ready = vi.fn();
    const stop = onFileReady(ready);
    iphone(() => Promise.reject(new DOMException("closed", "AbortError")));
    await handOver(file);
    expect(ready).not.toHaveBeenCalled();
    iphone(() => Promise.reject(new DOMException("no tap", "NotAllowedError")));
    await handOver(file);
    expect(ready).toHaveBeenCalledExactlyOnceWith(file);
    stop();
    iphone(() => Promise.reject(new DOMException("broken", "DataError")));
    await expect(handOver(file)).rejects.toThrow("broken");
  });

  it("keep the name the server gives them", () => {
    expect(fileNameOf("inline; filename*=UTF-8''Contract%20sal%C4%83.pdf")).toBe("Contract sală.pdf");
    expect(fileNameOf('attachment; filename="guests.csv"')).toBe("guests.csv");
    expect(fileNameOf(null)).toBeNull();
  });

  it("are fetched with their name, and a refusal isn't handed over as a file", async () => {
    vi.stubGlobal("window", new EventTarget());
    const share = vi.fn<(data: { files: File[] }) => Promise<void>>(async () => {});
    vi.stubGlobal("navigator", { userAgent: "iPhone", maxTouchPoints: 5, standalone: true, share });
    vi.stubGlobal(
      "fetch",
      async () =>
        new Response("a,b", {
          headers: { "content-type": "text/csv", "content-disposition": 'attachment; filename="guests.csv"' },
        }),
    );
    await downloadFromApi("/api/v1/export/guests");
    const list = itemAt(itemAt(share.mock.calls, 0)[0].files, 0);
    expect([list.name, list.type, await list.text()]).toEqual(["guests.csv", "text/csv", "a,b"]);
    vi.stubGlobal("fetch", async () => new Response("{}", { status: 403 }));
    await expect(downloadFromApi("/api/v1/export/guests")).rejects.toMatchObject({ status: 403 });
    expect(share).toHaveBeenCalledTimes(1);
  });

  it("include the PDFs made in the app", async () => {
    vi.stubGlobal("window", new EventTarget());
    const share = vi.fn<(data: { files: File[] }) => Promise<void>>(async () => {});
    vi.stubGlobal("navigator", { userAgent: "iPhone", maxTouchPoints: 5, standalone: true, share });
    vi.stubGlobal("fetch", async () => new Response("font"));
    vi.stubGlobal("document", { cookie: "", documentElement: { dataset: {} } });
    const saved = vi.fn();
    const stop = onFileSaved(saved);
    const about = { weddingName: "Nunta Ană & 李小龙", eventDate: "2027-05-28", generatedOn: "2027-01-01" };
    await downloadPdf("buget", about, async () => new Uint8Array([1]));
    stop();
    const [file] = itemAt(share.mock.calls, 0)[0].files;
    expect(file).toMatchObject({ name: "buget-nunta-ana-李小龙-28-mai-2027.pdf", type: "application/pdf" });
    expect(saved).toHaveBeenCalledExactlyOnceWith({ file, isDownload: false, unreadable: ["李小龙"] });
  });
});
