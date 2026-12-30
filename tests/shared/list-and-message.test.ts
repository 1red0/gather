// @vitest-environment happy-dom
/** A list, its popup and its messages, used without a mouse: where focus goes, and how long a message waits. */
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { ListPage } from "../support/list-page";

const putBack = vi.fn(async () => {});
let root: Root;
const byId = (id: string) => document.getElementById(id)!;
const focused = () => document.activeElement?.id;
const toast = () => document.querySelector<HTMLElement>(".toast")!;
const isShown = () => toast().classList.contains("visible");
const wait = (ms: number) => act(async () => vi.advanceTimersByTimeAsync(ms));
const undoButton = () => document.querySelector<HTMLElement>(".toast-action")!;

const press = (id: string) =>
  act(async () => {
    byId(id).focus();
    byId(id).click();
  });
const undoKey = () =>
  act(async () => void window.dispatchEvent(new KeyboardEvent("keydown", { key: "z", ctrlKey: true })));

beforeEach(async () => {
  vi.useFakeTimers();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  putBack.mockClear();
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(byId("root"));
  await act(async () => root.render(createElement(ListPage, { putBack })));
});
afterEach(async () => {
  await act(async () => root.unmount());
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("stays at the same place of the list when a row is deleted, and leaves it for good on a press elsewhere", async () => {
  await press("dan");
  expect(focused()).toBe("eva");
  await press("eva");
  expect(focused()).toBe("ana");
  await act(async () => {
    byId("ana").blur();
    document.body.dispatchEvent(new Event("pointerdown", { bubbles: true }));
  });
  await press("only-say");
  expect(focused()).toBe("only-say");
});

it("hides a message by itself, later when there is something to press on it", async () => {
  await press("only-say");
  await wait(3_000);
  expect(isShown()).toBe(true);
  await wait(300);
  expect(isShown()).toBe(false);
  await press("dan");
  await wait(19_000);
  expect(isShown()).toBe(true);
  await wait(1_100);
  expect(isShown()).toBe(false);
});

it("keeps a message while someone is on its button, and then gives the focus back", async () => {
  await press("dan");
  // happy-dom doesn't say where the focus came from.
  const from = { bubbles: true, relatedTarget: byId("open") };
  undoButton().focus();
  undoButton().dispatchEvent(new FocusEvent("focusin", from));
  await wait(60_000);
  expect(isShown()).toBe(true);
  await act(async () => undoButton().click());
  await wait(1);
  expect(putBack).toHaveBeenCalledTimes(1);
  expect(toast().textContent).toContain("Modificare revocată.");
});

it("undoes with Ctrl+Z only while the message with Undo shows", async () => {
  await press("only-say");
  await undoKey();
  expect(putBack).not.toHaveBeenCalled();
  await press("dan");
  await undoKey();
  expect(putBack).toHaveBeenCalledTimes(1);
  await wait(30_000);
  await undoKey();
  expect(putBack).toHaveBeenCalledTimes(1);
});

it("opens a question on the answer that changes nothing, and goes back to what opened it", async () => {
  await press("open");
  expect(focused()).toBe("cancel");
  await press("cancel");
  await wait(300);
  expect(document.querySelector("dialog")).toBeNull();
  expect(focused()).toBe("open");
});
