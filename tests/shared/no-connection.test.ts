// @vitest-environment happy-dom
/** A page and a form without internet: what they say, and the page that loads by itself once it is back. */
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { api } from "@/shared/client/api";
import { useAction } from "@/shared/hooks/useAction";
import { useLoaded } from "@/shared/hooks/useLoaded";

const MISSING = "Conexiunea la internet lipsește sau e prea slabă.";
const fetched = vi.fn<() => Promise<Response>>();
let root: Root;
let isOffline: boolean;

function Page() {
  const { data, error } = useLoaded<{ title: string }>("/api/v1/tasks/1", "Lista nu a putut fi încărcată.");
  const { error: saveError, run } = useAction();
  const save = () => void run(() => api("/api/v1/tasks", { method: "POST", body: {} }), "Nu s-a salvat.");
  return createElement(
    "main",
    null,
    createElement("p", { id: "page" }, data?.title ?? error),
    createElement("button", { onClick: save }, saveError),
  );
}

const text = (selector: string) => document.querySelector(selector)?.textContent;
const wait = (ms: number) => act(async () => vi.advanceTimersByTimeAsync(ms));

beforeEach(async () => {
  vi.useFakeTimers();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  isOffline = true;
  fetched.mockReset().mockImplementation(async () => {
    if (isOffline) throw new TypeError("Failed to fetch");
    return Response.json({ title: "Sună fotograful" });
  });
  vi.stubGlobal("fetch", fetched);
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.getElementById("root")!);
  await act(async () => root.render(createElement(Page)));
});
afterEach(async () => {
  await act(async () => root.unmount());
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("a page says that the internet is missing and tries again by itself, less and less often", async () => {
  expect(text("#page")).toBe(`${MISSING} Lista nu a putut fi încărcată. Se încarcă singur când revine conexiunea.`);
  await wait(2_000);
  expect(fetched).toHaveBeenCalledTimes(2);
  await wait(3_900);
  expect(fetched).toHaveBeenCalledTimes(2);
  isOffline = false;
  await wait(200);
  expect(text("#page")).toBe("Sună fotograful");
  // It has what it wanted.
  await wait(120_000);
  expect(fetched).toHaveBeenCalledTimes(3);
});

it("a page loads as soon as the browser says that the internet is back", async () => {
  await wait(20_000);
  isOffline = false;
  await act(async () => void window.dispatchEvent(new Event("online")));
  expect(text("#page")).toBe("Sună fotograful");
});

it("a form says that nothing in it is lost, and doesn't send anything by itself", async () => {
  await act(async () => document.querySelector("button")!.click());
  expect(text("button")).toBe(`${MISSING} Nu s-a salvat. Nimic de aici nu se pierde: încearcă din nou când revine.`);
  isOffline = false;
  await wait(60_000);
  expect(fetched.mock.calls.filter((call) => (call as unknown[])[0] === "/api/v1/tasks")).toHaveLength(1);
});
