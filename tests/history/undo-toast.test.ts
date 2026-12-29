/** Undoing from the message that says what was done. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { findChangeEntry, findDeleteEntry, undoChange } from "@/shared/client/undo";
import { setCurrentLang } from "@/shared/i18n";

afterEach(() => {
  setCurrentLang("ro");
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("undo from a message", () => {
  const entries = [
    { id: 9, action: "update", entity_id: 4, undone_at: null },
    { id: 8, action: "delete", entity_id: 4, undone_at: 123 },
    { id: 7, action: "delete", entity_id: 4, undone_at: null },
    { id: 6, action: "delete", entity_id: 5, undone_at: null },
  ];

  beforeEach(() => {
    vi.stubGlobal("window", { location: { pathname: "/guests", search: "", assign: vi.fn() } });
  });

  it("finds the latest change to that record that is not undone yet", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(entries), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await findDeleteEntry(4)).toBe(7);
    expect(await findChangeEntry("update", 4)).toBe(9);
    expect(await findDeleteEntry(99)).toBeNull();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/history?offset=0&limit=10",
      expect.objectContaining({ method: "GET" }),
    );
  });

  it("undoes it through the history endpoint", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ id: 7 }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await undoChange(7);
    expect(fetchMock).toHaveBeenCalledWith("/api/v1/history/7/undo", expect.objectContaining({ method: "POST" }));
  });
});
