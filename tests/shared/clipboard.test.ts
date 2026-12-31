import { afterEach, describe, expect, it, vi } from "vitest";

import { copyText, settleWithin } from "@/shared/client/clipboard";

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
