// @vitest-environment happy-dom
/** Coming back to an open page loads it again, without losing anything. */
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { watchTyping } from "@/shared/client/unsaved";
import { useOnReturn } from "@/shared/hooks/useOnReturn";
import { useUnsaved } from "@/shared/hooks/useUnsaved";

const load = vi.fn<() => void>();
let root: Root;

function Page({ changed }: { changed: boolean }) {
  useOnReturn(load);
  useUnsaved(changed);
  return null;
}
const show = (changed: boolean) => act(async () => root.render(createElement(Page, { changed })));
const comeBack = () => window.dispatchEvent(new Event("focus"));

beforeEach(async () => {
  vi.useFakeTimers();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  load.mockReset();
  document.body.innerHTML = "";
  root = createRoot(document.createElement("div"));
  await show(false);
});
afterEach(async () => {
  await act(async () => root.unmount());
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("loads once for a return, however many ways the browser tells it", () => {
  comeBack();
  document.dispatchEvent(new Event("visibilitychange"));
  expect(load).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(60_000);
  comeBack();
  expect(load).toHaveBeenCalledTimes(2);
});

it("waits until a dialog is closed", () => {
  document.body.innerHTML = "<dialog open></dialog>";
  comeBack();
  vi.advanceTimersByTime(60_000);
  expect(load).not.toHaveBeenCalled();
  document.body.innerHTML = "";
  vi.advanceTimersByTime(2_000);
  expect(load).toHaveBeenCalledTimes(1);
});

it("waits until what was changed on the page is saved", async () => {
  await show(true);
  comeBack();
  vi.advanceTimersByTime(60_000);
  expect(load).not.toHaveBeenCalled();
  await show(false);
  vi.advanceTimersByTime(2_000);
  expect(load).toHaveBeenCalledTimes(1);
});

it("counts text as typed until it is taken out or its field is gone, never a search or a tick", () => {
  document.body.innerHTML = '<input type="search"><input type="checkbox"><textarea></textarea>';
  const watching = new AbortController();
  const hasTyped = watchTyping(watching.signal);
  const type = (selector: string, value: string) => {
    const field = document.querySelector<HTMLInputElement>(selector)!;
    field.value = value;
    field.dispatchEvent(new Event("input", { bubbles: true }));
  };
  type("[type=search]", "Ana");
  type("[type=checkbox]", "on");
  expect(hasTyped()).toBe(false);
  type("textarea", "Un mesaj");
  expect(hasTyped()).toBe(true);
  type("textarea", "");
  expect(hasTyped()).toBe(false);
  type("textarea", "Alt mesaj");
  document.body.innerHTML = "";
  expect(hasTyped()).toBe(false);
  watching.abort();
});
