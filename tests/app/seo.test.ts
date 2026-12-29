/**
 * What search engines and link previews may see: the rules in AGENTS.md
 * ("Search engines and link previews"). A page that fails here is either open
 * to search engines by mistake or missing something they need.
 */
import fs from "node:fs";
import path from "node:path";

import type { Metadata } from "next";
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import nextConfig from "../../next.config";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import { SEARCHABLE_PAGES, SITE_URL } from "@/shared/site";
import { config as proxyConfig, proxy } from "@/proxy";
import { itemAt } from "@/shared/item-at";

const root = path.resolve(import.meta.dirname, "../..");
const app = path.join(root, "src/app");
const sources: Partial<Record<string, () => Promise<{ metadata?: Metadata }>>> = import.meta.glob(
  "../../src/app/**/{page,layout}.tsx",
);

/** Every page: its address, its file, and its metadata on top of its layouts', as Next.js merges them. */
const pages = await Promise.all(
  fs
    .readdirSync(app, { recursive: true, encoding: "utf8" })
    .map((file) => file.replaceAll("\\", "/"))
    .filter((file) => /(^|\/)page\.tsx$/.test(file))
    .map(async (file) => {
      const folders = file.split("/").slice(0, -1);
      const layouts = [...Array(folders.length + 1).keys()].map((depth) =>
        [...folders.slice(0, depth), "layout.tsx"].join("/"),
      );
      let metadata: Metadata = {};
      for (const source of [...layouts, file])
        metadata = { ...metadata, ...(await sources[`../../src/app/${source}`]?.())?.metadata };
      return { address: `/${folders.filter((folder) => !folder.startsWith("(")).join("/")}`, file, metadata };
    }),
);
const page = (address: string) => pages.find((one) => one.address === address)!;
const searchable = SEARCHABLE_PAGES.map(page);
const preview = ({ metadata }: { metadata: Metadata }) =>
  metadata.openGraph as {
    title: string;
    description: string;
    url?: string;
    images: Array<{ url: string; width: number; height: number; alt: string }>;
  };

describe("private pages", () => {
  it("are kept out of search engines, all but the few meant for them", () => {
    expect(pages.length).toBeGreaterThan(20);
    const open = pages
      .filter(({ metadata }) => (metadata.robots as { index?: boolean } | undefined)?.index !== false)
      .map(({ address }) => address);
    expect(open.sort()).toEqual([...SEARCHABLE_PAGES].sort());
  });

  it("say so in the answer's headers too, for private links and the API", async () => {
    const rules = await nextConfig.headers!();
    for (const source of ["/rsvp/:path*", "/invite/:path*", "/api/:path*"]) {
      expect(rules.find((rule) => rule.source === source)?.headers, source).toContainEqual({
        key: "X-Robots-Tag",
        value: "noindex, nofollow",
      });
    }
  });

  it("can be opened by a search engine, which otherwise never reads that they are private", () => {
    const { disallow } = robots().rules as { disallow: string };
    expect(disallow).toBe("/api/auth/");
  });

  it("never build a title or a preview from what a link opens", () => {
    for (const { file } of pages.filter(({ address }) => address.includes("["))) {
      expect(fs.readFileSync(path.join(app, file), "utf8"), file).not.toContain("generateMetadata");
    }
  });
});

describe("pages for search engines", () => {
  it("each have a title and a description of their own, of a length that is shown whole", () => {
    for (const { address, metadata } of searchable) {
      const title = metadata.title as string;
      expect(title, address).toMatch(/Gather/);
      expect(title.length, address).toBeLessThanOrEqual(60);
      expect(metadata.description!.length, address).toBeGreaterThanOrEqual(70);
      expect(metadata.description!.length, address).toBeLessThanOrEqual(160);
    }
    for (const key of ["title", "description"] as const)
      expect(new Set(searchable.map(({ metadata }) => metadata[key])).size, key).toBe(searchable.length);
  });

  it("have one address, and open without signing in", () => {
    for (const { address, metadata } of searchable) {
      expect(metadata.alternates?.canonical).toBe(address);
      expect(preview({ metadata }).url).toBe(address);
      expect(proxy(new NextRequest(`http://test.local${address}`)).headers.get("x-middleware-next"), address).toBe("1");
    }
  });

  it("name their other language, both ways, or search engines ignore it", () => {
    const languages = { ro: "/", en: "/en", "x-default": "/" };
    for (const address of ["/", "/en"]) expect(page(address).metadata.alternates?.languages).toEqual(languages);
    const absolute = Object.fromEntries(
      Object.entries(languages).map(([lang, address]) => [lang, `${SITE_URL}${address}`]),
    );
    expect(
      sitemap()
        .filter((entry) => entry.alternates)
        .map(({ url, alternates }) => [url, alternates?.languages]),
    ).toEqual([
      [`${SITE_URL}/`, absolute],
      [`${SITE_URL}/en`, absolute],
    ]);
    expect(page("/en").metadata.openGraph).toMatchObject({
      locale: "en_GB",
      images: [{ url: "/link-preview-en.jpg" }],
    });
  });

  it("are the whole sitemap, which robots.txt names", () => {
    expect(sitemap().map(({ url }) => url)).toEqual(SEARCHABLE_PAGES.map((address) => `${SITE_URL}${address}`));
    expect(robots().sitemap).toBe(`${SITE_URL}/sitemap.xml`);
  });
});

describe("link previews", () => {
  it("show an invitation for an RSVP link, not the planning app", () => {
    expect(preview(page("/rsvp/[token]"))).toMatchObject({
      title: "Invitație la nuntă",
      images: [{ url: "/link-preview-invitation.jpg" }],
    });
  });

  it("have a picture of the size and weight chat apps take, open to them", () => {
    const matcher = new RegExp(`^${proxyConfig.matcher[0]}$`);
    const pictures = pages.map((one) => itemAt(preview(one).images, 0));
    for (const { url, width, height, alt } of new Map(pictures.map((picture) => [picture.url, picture])).values()) {
      const file = fs.readFileSync(path.join(root, "public", url));
      expect(file.length, url).toBeLessThan(300_000);
      // A JPEG's frame header: FF C0 (or C2), two bytes of length, one of precision, then height and width.
      const frame = Math.max(file.indexOf(Buffer.from([0xff, 0xc0])), file.indexOf(Buffer.from([0xff, 0xc2])));
      expect([file.readUInt16BE(frame + 7), file.readUInt16BE(frame + 5)], url).toEqual([1200, 630]);
      expect([width, height]).toEqual([1200, 630]);
      expect(alt).not.toBe("");
      expect(matcher.test(url), url).toBe(false);
    }
  });
});

describe("the vercel.app address, once the app has its own domain", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });
  async function redirects(environment: string, domain: string) {
    vi.stubEnv("VERCEL_ENV", environment);
    vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", domain);
    vi.resetModules();
    return (await import("../../next.config")).default.redirects!();
  }

  it("sends pages to the new one, but keeps RSVP links, the API and files", async () => {
    const rules = await redirects("production", "wedding.example.com");
    expect(rules).toHaveLength(1);
    const rule = itemAt(rules, 0);
    expect(rule).toMatchObject({ destination: "https://wedding.example.com/:path", permanent: true });

    const host = new RegExp(`^${itemAt(rule.has!, 0).value}$`);
    expect(host.test("my-app.vercel.app")).toBe(true);
    expect(host.test("wedding.example.com")).toBe(false);

    const source = new RegExp(`^${rule.source.replace(":path", "")}$`);
    for (const address of ["/", "/login", "/guests", "/invite/abc", "/sign-up/google"])
      expect(source.test(address), address).toBe(true);
    for (const address of [
      "/rsvp/abc",
      "/api/rsvp/abc",
      "/api/auth/google/callback",
      "/_next/static/a.js",
      "/robots.txt",
    ])
      expect(source.test(address), address).toBe(false);
  });

  it("stays as it is on previews and without a domain", async () => {
    expect(await redirects("preview", "wedding.example.com")).toEqual([]);
    expect(await redirects("production", "my-app.vercel.app")).toEqual([]);
  });
});
