/** How the app is decorated and its titles written: saved once for the whole wedding, and undoable. */
import { afterEach, describe, expect, it, vi } from "vitest";

import { translateSummary } from "@/features/history/model/history-text";
import { shownLettering, shownLook, shownMaterial, shownPalette } from "@/shared/appearance/theme";
import { loadAppearance, pickLook } from "@/shared/appearance/wedding-appearance";
import { LOOKS } from "@/shared/domain/enums";

import { call, cookieJar, signIn, TEST_USER, type Routes } from "./helpers";

const routes = async () => ({
  look: (await import("@/app/api/v1/look/route")) as Routes,
  lettering: (await import("@/app/api/v1/lettering/route")) as Routes,
  material: (await import("@/app/api/v1/material/route")) as Routes,
  history: (await import("@/app/api/v1/history/route")) as Routes,
  undo: (await import("@/app/api/v1/history/[id]/undo/route")) as Routes,
  login: (await import("@/app/api/auth/login/route")) as Routes,
});

describe("the app's look on the server", () => {
  it("starts with vines and growing numbers, changes for everyone and can be undone", async () => {
    const api = await routes();
    expect((await call(api.look, "GET")).status).toBe(401);
    await signIn();
    expect((await call(api.look, "GET")).body).toEqual({ look: "vine-numbers" });
    expect((await call(api.look, "PUT", { body: { look: "cactus" } })).status).toBe(422);

    const saved = await call(api.look, "PUT", { body: { look: "save-the-date" } });
    expect(saved.body).toEqual({ look: "save-the-date", change_id: expect.any(Number) });
    expect((await call(api.look, "PUT", { body: { look: "save-the-date" } })).body.change_id).toBeNull();

    cookieJar.clear();
    expect((await call(api.login, "POST", { body: TEST_USER })).body.look).toBe("save-the-date");
    expect((await call(api.undo, "POST", { params: { id: String(saved.body.change_id) } })).status).toBe(200);
    expect((await call(api.look, "GET")).body.look).toBe("vine-numbers");
  });

  it("is named in Romanian in the history, whichever it is", async () => {
    const api = await routes();
    await signIn();
    for (const look of LOOKS.toReversed()) {
      await call(api.look, "PUT", { body: { look } });
      const { summary } = (await call(api.history, "GET", { query: "offset=0&limit=1" })).body[0];
      expect(summary).toBe(`Changed the app's look to ${look}`);
      expect(translateSummary(summary)).toMatch(/^Decorul aplicației a fost schimbat în „[A-Z][^-]+”$/);
    }
  });
});

describe("the lettering on the server", () => {
  it("is simple until somebody picks the other one, whatever the look, and can be undone", async () => {
    const api = await routes();
    expect((await call(api.lettering, "GET")).status).toBe(401);
    await signIn();
    await call(api.look, "PUT", { body: { look: "save-the-date" } });
    expect((await call(api.lettering, "GET")).body).toEqual({ lettering: "simple" });
    expect((await call(api.lettering, "PUT", { body: { lettering: "comic" } })).status).toBe(422);

    const saved = await call(api.lettering, "PUT", { body: { lettering: "script" } });
    expect(saved.body).toEqual({ lettering: "script", change_id: expect.any(Number) });
    const { summary } = (await call(api.history, "GET", { query: "offset=0&limit=1" })).body[0];
    expect(translateSummary(summary)).toBe("Scrisul aplicației a fost schimbat în „Titluri caligrafice”");

    cookieJar.clear();
    expect((await call(api.login, "POST", { body: TEST_USER })).body).toMatchObject({
      look: "save-the-date",
      lettering: "script",
    });
    expect((await call(api.undo, "POST", { params: { id: String(saved.body.change_id) } })).status).toBe(200);
    expect((await call(api.lettering, "GET")).body.lettering).toBe("simple");
  });
});

describe("the app's material on the server", () => {
  it("is smooth until somebody picks the other one, whatever the look, and can be undone", async () => {
    const api = await routes();
    expect((await call(api.material, "GET")).status).toBe(401);
    await signIn();
    await call(api.look, "PUT", { body: { look: "save-the-date" } });
    expect((await call(api.material, "GET")).body).toEqual({ material: "smooth" });
    expect((await call(api.material, "PUT", { body: { material: "marble" } })).status).toBe(422);

    const saved = await call(api.material, "PUT", { body: { material: "watercolour" } });
    expect(saved.body).toEqual({ material: "watercolour", change_id: expect.any(Number) });
    const { summary } = (await call(api.history, "GET", { query: "offset=0&limit=1" })).body[0];
    expect(translateSummary(summary)).toBe("Materialul aplicației a fost schimbat în „Acuarelă”");

    cookieJar.clear();
    expect((await call(api.login, "POST", { body: TEST_USER })).body).toMatchObject({
      look: "save-the-date",
      lettering: "simple",
      material: "watercolour",
    });
    expect((await call(api.undo, "POST", { params: { id: String(saved.body.change_id) } })).status).toBe(200);
    expect((await call(api.material, "GET")).body.material).toBe("smooth");
  });
});

describe("the app's look in the browser", () => {
  afterEach(() => vi.unstubAllGlobals());

  /** A page with these cookies, and a server that has these settings saved. */
  function browser(
    cookie: string,
    saved: { palette: string; look: string; lettering: string; material: string },
    save = 200,
  ) {
    vi.stubGlobal("window", new EventTarget());
    vi.stubGlobal("document", { cookie });
    vi.stubGlobal("fetch", async (_: string, init?: RequestInit) =>
      init?.method === "PUT"
        ? new Response(JSON.stringify({ ...saved, change_id: 7, detail: "Internal server error" }), { status: save })
        : new Response(JSON.stringify(saved)),
    );
  }

  it("follows what is saved, the colours too", async () => {
    // A stand-in for the browser's cookie jar, which keeps both.
    const jar = new Map<string, string>();
    browser("", { palette: "blue", look: "leaves", lettering: "script", material: "watercolour" });
    vi.stubGlobal("document", {
      get cookie() {
        return [...jar].map(([name, value]) => `${name}=${value}`).join("; ");
      },
      set cookie(line: string) {
        const [, name, value] = /^([^=]+)=([^;]*)/.exec(line)!;
        jar.set(name, value);
      },
    });
    expect(shownLook()).toBe("vine-numbers");
    await loadAppearance();
    expect([shownPalette(), shownLook(), shownLettering(), shownMaterial()]).toEqual([
      "blue",
      "leaves",
      "script",
      "watercolour",
    ]);
  });

  it("shows a pick at once, and goes back when the save fails", async () => {
    browser("gather.look=vine", { palette: "green", look: "vine", lettering: "simple", material: "smooth" }, 500);
    const saving = pickLook("plain");
    expect(shownLook()).toBe("plain");
    await expect(saving).rejects.toThrow("Internal server error");
    expect(shownLook()).toBe("vine");
  });
});
