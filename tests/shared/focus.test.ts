// @vitest-environment happy-dom
import { beforeEach, expect, it } from "vitest";

import { focusAgain, focusPlace, placeIn } from "@/shared/client/focus";
import { isUndoKey } from "@/shared/client/keyboard";

const byId = (id: string) => document.getElementById(id)!;

beforeEach(() => {
  document.body.innerHTML = `
    <main id="main-content" tabindex="-1">
      <ul id="list">
        <li><button id="edit1"></button><button id="delete1"></button></li>
        <li><button id="edit2"></button><button id="delete2"></button></li>
        <li><button id="link3"></button><button id="edit3"></button><button id="delete3"></button></li>
      </ul>
      <div id="chips"><button id="ana"></button><button id="dan"></button></div>
      <input id="typing" />
    </main>`;
});

/** Removes the row of a control that has the focus. */
function leave(control: string, row: Element) {
  byId(control).focus();
  const list = row.parentElement!;
  const place = placeIn(list, byId(control))!;
  row.remove();
  (document.activeElement as HTMLElement).blur();
  focusPlace(list, place);
  return document.activeElement?.id;
}

it("goes to the same button of the row that took the place of a removed one", () => {
  expect(leave("delete1", byId("delete1").parentElement!)).toBe("delete2");
  expect(leave("edit2", byId("edit2").parentElement!)).toBe("link3");
  expect(leave("delete3", byId("delete3").parentElement!)).toBe("main-content");
});

it("goes to the next of a list of buttons, and to the last after the end", () => {
  expect(leave("ana", byId("ana"))).toBe("dan");
  expect(placeIn(byId("chips"), byId("typing"))).toBeNull();
});

it("counts a table's rows, in however many bodies they are drawn", () => {
  const row = (id: string) => `<tr><td><button id="${id}"></button></td></tr>`;
  const rows = `<tbody>${row("row1")}${row("row2")}</tbody><tbody>${row("row3")}</tbody>`;
  byId("chips").outerHTML = `<table id="guests"><thead>${row("sort")}</thead>${rows}</table>`;
  const place = placeIn(byId("guests"), byId("row2"))!;
  byId("row2").closest("tr")!.remove();
  focusPlace(byId("guests"), place);
  expect(document.activeElement?.id).toBe("row3");
  expect(placeIn(byId("guests"), byId("sort"))).toBeNull();
});

it("leaves the focus alone when it is on something", () => {
  const place = placeIn(byId("chips"), byId("ana"))!;
  byId("ana").remove();
  byId("typing").focus();
  focusPlace(byId("chips"), place);
  focusAgain(byId("dan"));
  expect(document.activeElement?.id).toBe("typing");
});

it("goes back to what opened a popup, or to the page when that is gone", () => {
  focusAgain(byId("dan"));
  expect(document.activeElement?.id).toBe("dan");
  byId("dan").blur();
  focusAgain(document.createElement("button"));
  expect(document.activeElement?.id).toBe("main-content");
});

it("knows Ctrl+Z that is not about typing", () => {
  const press = (target: string, init: KeyboardEventInit) => {
    const event = new KeyboardEvent("keydown", { key: "z", bubbles: true, ...init });
    byId(target).dispatchEvent(event);
    return isUndoKey(event);
  };
  expect(press("ana", { ctrlKey: true })).toBe(true);
  expect(press("ana", { metaKey: true })).toBe(true);
  expect(press("ana", {})).toBe(false);
  expect(press("ana", { ctrlKey: true, shiftKey: true })).toBe(false);
  expect(press("typing", { ctrlKey: true })).toBe(false);
  document.body.insertAdjacentHTML("beforeend", "<dialog open></dialog>");
  expect(press("ana", { ctrlKey: true })).toBe(false);
});
