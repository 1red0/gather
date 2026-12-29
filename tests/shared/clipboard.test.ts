import { afterEach, describe, expect, it, vi } from "vitest";

import { copyText, settleWithin, startClipboardWrite } from "@/shared/client/clipboard";
import { itemAt } from "@/shared/item-at";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("settleWithin", () => {
  it("gives the answer when it comes in time", async () => {
    await expect(settleWithin(Promise.resolve(true), 50)).resolves.toBe(true);
    await expect(settleWithin(Promise.reject(new Error("no")), 50)).resolves.toBe(false);
  });

  it("gives up on a copy the browser leaves pending", async () => {
    vi.useFakeTimers();
    const answer = settleWithin(new Promise<boolean>(() => {}), 1500);
    vi.advanceTimersByTime(1500);
    await expect(answer).resolves.toBe(false);
  });
});

describe("startClipboardWrite", () => {
  it("is false without the Clipboard API", async () => {
    vi.stubGlobal("ClipboardItem", undefined);
    await expect(startClipboardWrite(Promise.resolve("https://x/rsvp/abc"))).resolves.toBe(false);
  });

  it("copies the link once it arrives, and reports a refusal", async () => {
    type Items = Record<string, Promise<Blob>>;
    let written: Blob | undefined;
    const write = vi.fn(async (clipboardItems: Array<{ items: Items }>) => {
      written = await itemAt(clipboardItems, 0).items["text/plain"];
    });
    vi.stubGlobal("ClipboardItem", function ClipboardItem(items: Items) {
      return { items };
    });
    vi.stubGlobal("navigator", { clipboard: { write } });
    await expect(startClipboardWrite(Promise.resolve("https://x/rsvp/abc"))).resolves.toBe(true);
    expect(await written?.text()).toBe("https://x/rsvp/abc");

    write.mockRejectedValueOnce(new Error("NotAllowedError"));
    await expect(startClipboardWrite(Promise.resolve("https://x/rsvp/abc"))).resolves.toBe(false);
  });
});

describe("copyText", () => {
  /** A page whose copy command answers `works`. */
  function page(works: boolean, writeText: () => Promise<void>) {
    const field = { setAttribute: vi.fn(), focus: vi.fn(), setSelectionRange: vi.fn(), remove: vi.fn(), value: "" };
    const execCommand = vi.fn(() => works);
    vi.stubGlobal("HTMLElement", function HTMLElement() {});
    vi.stubGlobal("document", {
      activeElement: null,
      querySelectorAll: () => [],
      body: { append: vi.fn() },
      createElement: () => field,
      execCommand,
    });
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    return { field, execCommand };
  }

  it("copies during the tap, without the Clipboard API that Chrome on iPhone holds back", async () => {
    const writeText = vi.fn(() => new Promise<void>(() => {}));
    const { field, execCommand } = page(true, writeText);
    const answer = copyText("https://x/rsvp/abc");
    // Already done, before anything is awaited.
    expect(execCommand).toHaveBeenCalledWith("copy");
    expect(field.value).toBe("https://x/rsvp/abc");
    expect(field.remove).toHaveBeenCalled();
    await expect(answer).resolves.toBe(true);
    expect(writeText).not.toHaveBeenCalled();
  });

  it("falls back to the Clipboard API, and doesn't wait for good", async () => {
    page(false, () => Promise.resolve());
    await expect(copyText("a")).resolves.toBe(true);
    page(false, () => Promise.reject(new Error("NotAllowedError")));
    await expect(copyText("a")).resolves.toBe(false);
    vi.useFakeTimers();
    page(false, () => new Promise<void>(() => {}));
    const answer = copyText("a");
    await vi.advanceTimersByTimeAsync(1000);
    await expect(answer).resolves.toBe(false);
  });
});
