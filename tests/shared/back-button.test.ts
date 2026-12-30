/** Back closes popups, over a made-up browser history. */
import { afterEach, beforeEach, expect, it, vi } from "vitest";

/** Until every step the browser was asked for is done. */
const tick = () => vi.runAllTimersAsync();

/** A browser with a page before this one. */
function browser() {
  const entries: Array<{ href: string; state: object | null }> = [
    { href: "/dashboard", state: null },
    { href: "/guests", state: null },
  ];
  let at = 1;
  const heard: Array<(event: { stopImmediatePropagation: () => void }) => void> = [];
  const router = vi.fn();
  const location = { href: "/guests" };
  const go = (steps: number) =>
    void setTimeout(() => {
      at += steps;
      location.href = entries[at]?.href ?? "";
      const stop = vi.fn();
      for (const listener of heard) listener({ stopImmediatePropagation: stop });
      if (stop.mock.calls.length === 0) router(location.href);
    });
  const history = {
    get state() {
      return entries[at]?.state ?? null;
    },
    pushState: (state: object) => {
      entries.splice(++at, entries.length, { href: location.href, state });
    },
    go,
  };
  const addEventListener = (_: string, listener: (typeof heard)[number]) => {
    if (!heard.includes(listener)) heard.push(listener);
  };
  vi.stubGlobal("window", { history, location, addEventListener });
  return { back: () => go(-1), router, depth: () => at - 1 };
}

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
});
afterEach(() => vi.useRealTimers());

const load = async () => (await import("@/shared/client/back-button")).closeOnBack;

it("closes the popup on top, one at a time, and then leaves the page", async () => {
  const { back, router, depth } = browser();
  const closeOnBack = await load();
  const closed: string[] = [];
  const open = (name: string) => {
    const done = closeOnBack(() => {
      closed.push(name);
      done();
    });
  };
  open("form");
  open("question");
  back();
  await tick();
  expect(closed).toEqual(["question"]);
  back();
  await tick();
  expect(closed).toEqual(["question", "form"]);
  expect(depth()).toBe(0);
  expect(router).not.toHaveBeenCalled();
  back();
  await tick();
  expect(router).toHaveBeenCalledWith("/dashboard");
});

it("keeps a popup that asks first, and leaves nothing behind when it closes by itself", async () => {
  const { back, router, depth } = browser();
  const closeOnBack = await load();
  const ask = vi.fn();
  const done = closeOnBack(ask);
  back();
  await tick();
  back();
  await tick();
  expect(ask).toHaveBeenCalledTimes(2);
  expect(depth()).toBe(1);
  done();
  done();
  await tick();
  expect(depth()).toBe(0);
  expect(router).not.toHaveBeenCalled();
});
