// @vitest-environment happy-dom
/** Each tab keeps the wedding it shows, in its own history entries. */
import { beforeEach, expect, it, vi } from "vitest";

/** The page loads (again): only what the browser keeps is still there. */
async function load() {
  vi.resetModules();
  for (const write of ["pushState", "replaceState"]) Reflect.deleteProperty(window.history, write);
  return import("@/shared/client/page-wedding");
}

beforeEach(() => window.history.replaceState(null, ""));

it("knows its wedding after a reload, also when the router has written the entry since", async () => {
  const before = await load();
  expect(before.pageWedding()).toBeNull();
  before.showsWedding(7);
  window.history.pushState({ page: "guests" }, "");
  window.history.replaceState({ page: "guests, found" }, "");
  expect(window.history.state).toEqual({ page: "guests, found", wedding: 7 });
  expect((await load()).pageWedding()).toBe(7);
});

it("shows one wedding for as long as the page is open", async () => {
  const page = await load();
  page.showsWedding(7);
  page.showsWedding(8);
  expect(page.pageWedding()).toBe(7);
});

it("forgets it before another wedding is opened", async () => {
  const page = await load();
  page.showsWedding(7);
  page.forgetWedding();
  expect(page.pageWedding()).toBeNull();
  expect((await load()).pageWedding()).toBeNull();
});

it("tells who listens what the server refused, until they stop", async () => {
  const page = await load();
  const heard = vi.fn<(refused: string) => void>();
  const stop = page.onRefused(heard);
  page.sayRefused("wedding");
  stop();
  page.sayRefused("change");
  expect(heard.mock.calls).toEqual([["wedding"]]);
});
