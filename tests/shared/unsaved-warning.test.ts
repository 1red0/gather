// @vitest-environment happy-dom
/** Leaving a page with unsaved typing asks first. */
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { useUnsavedWarning } from "@/shared/hooks/useUnsavedWarning";

const ask = vi.fn<(question?: string) => boolean>();
let root: Root;

function Page({ changed }: { changed: boolean }) {
  useUnsavedWarning(changed);
  return null;
}
const show = (changed: boolean) => act(async () => root.render(createElement(Page, { changed })));

/** Follows a link; false when the page stopped it. The test itself never leaves. */
function follow(attributes = ""): boolean {
  document.body.insertAdjacentHTML("beforeend", `<a href="about:blank" ${attributes}><b>There</b></a>`);
  let followed = false;
  const arrive = (event: Event) => {
    followed = !event.defaultPrevented;
    event.preventDefault();
  };
  window.addEventListener("click", arrive, { once: true });
  const inside = document.body.querySelector("a:last-of-type b")!;
  inside.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
  window.removeEventListener("click", arrive);
  return followed;
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  window.confirm = ask;
  ask.mockReset().mockReturnValue(false);
  root = createRoot(document.createElement("div"));
});
afterEach(() => act(async () => root.unmount()));

it("asks before a link is followed only while something is unsaved", async () => {
  await show(false);
  expect(follow()).toBe(true);
  expect(ask).not.toHaveBeenCalled();
  await show(true);
  expect(follow()).toBe(false);
  ask.mockReturnValue(true);
  expect(follow()).toBe(true);
  expect(ask).toHaveBeenCalledTimes(2);
});

it("lets through a new tab and a download, which leave the page as it is", async () => {
  await show(true);
  expect(follow('target="_blank"')).toBe(true);
  expect(follow("download")).toBe(true);
  expect(ask).not.toHaveBeenCalled();
});

it("has the browser ask before the tab is closed", async () => {
  await show(true);
  const closing = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(closing);
  expect(closing.defaultPrevented).toBe(true);
});
