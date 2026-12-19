import { afterEach, describe, expect, it, vi } from "vitest";

import { settleWithin, startClipboardWrite } from "@/lib/client/clipboard";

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
    class FakeItem {
      constructor(public items: Record<string, Promise<Blob>>) {}
    }
    let written: Blob | undefined;
    const write = vi.fn(async (items: FakeItem[]) => {
      written = await items[0].items["text/plain"];
    });
    vi.stubGlobal("ClipboardItem", FakeItem);
    vi.stubGlobal("navigator", { clipboard: { write } });
    await expect(startClipboardWrite(Promise.resolve("https://x/rsvp/abc"))).resolves.toBe(true);
    expect(await written?.text()).toBe("https://x/rsvp/abc");

    write.mockRejectedValueOnce(new Error("NotAllowedError"));
    await expect(startClipboardWrite(Promise.resolve("https://x/rsvp/abc"))).resolves.toBe(false);
  });
});
