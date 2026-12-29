/**
 * Browser-side helpers: formatting, the API client, history summaries and
 * the resource screen configuration.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { fitPhoto, kindOf, newPaymentIds } from "@/features/attachments/model/attachments";
import { api, listAll } from "@/shared/client/api";
import {
  capitalize,
  daysUntil,
  dueLabel,
  formatDate,
  formatDateTime,
  humanize,
  todayIso,
} from "@/shared/client/format";
import { translateSummary } from "@/features/history/model/history-text";
import { pageNumbers, pageOf } from "@/shared/client/pages";
import { findChangeEntry, findDeleteEntry, undoChange } from "@/shared/client/undo";
import { choiceLabel, choices } from "@/features/records/model/choices";
import { findPartner, isCouple, isSpecialGuest, partnerLabel, weddingPartyFirst } from "@/features/guests/model/pairs";
import { resource, resourceKeys } from "@/features/records/model/resources";
import { setCurrentLang } from "@/shared/i18n";

import { aGuest } from "./records";

afterEach(() => {
  setCurrentLang("ro");
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("format", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2027, 0, 15, 12, 0));
  });

  it("humanizes values, translating known words", () => {
    setCurrentLang("en");
    expect(humanize(null)).toBe("Not set");
    expect(humanize(undefined)).toBe("Not set");
    expect(humanize("")).toBe("Not set");
    expect(humanize("photo_video_package")).toBe("Photo Video Package");
    setCurrentLang("ro");
    expect(humanize(null)).toBe("Necompletat");
    expect(humanize("vegetarian")).toBe("Vegetarian");
  });

  it("capitalizes", () => {
    expect(capitalize("ana")).toBe("Ana");
    expect(capitalize("")).toBe("");
  });

  it("knows today's date and counts days to a date", () => {
    expect(todayIso()).toBe("2027-01-15");
    expect(daysUntil("2027-01-15")).toBe(0);
    expect(daysUntil("2027-02-14")).toBe(30);
    expect(daysUntil("2027-01-10")).toBe(-5);
  });

  it("labels due dates", () => {
    setCurrentLang("en");
    expect(dueLabel("2027-01-15")).toBe("Due today");
    expect(dueLabel("2027-01-16")).toBe("Due tomorrow");
    expect(dueLabel("2027-01-20")).toBe("In 5 days");
    expect(dueLabel("2027-01-14")).toBe("1 day overdue");
    expect(dueLabel("2027-01-12")).toBe("3 days overdue");
    setCurrentLang("ro");
    expect(dueLabel("2027-01-15")).toBe("Scadent azi");
    expect(dueLabel("2027-02-14")).toBe("Peste 30 de zile");
  });

  it("formats dates in the interface language", () => {
    expect(formatDate(null)).toBe("");
    expect(formatDate(undefined)).toBe("");
    setCurrentLang("en");
    expect(formatDate("2027-06-12")).toBe("12 Jun 2027");
    expect(formatDateTime(new Date(2027, 5, 12, 18, 30).getTime())).toMatch(/12 Jun.*18:30/);
    setCurrentLang("ro");
    expect(formatDate("2027-06-12")).toMatch(/^12 iun\.? 2027$/);
  });
});

describe("API client", () => {
  const assign = vi.fn();

  function respond(status: number, body: unknown, json = true) {
    const fetchMock = vi.fn(async () =>
      json
        ? new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } })
        : new Response(String(body), { status }),
    );
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
  }

  beforeEach(() => {
    assign.mockReset();
    vi.stubGlobal("window", { location: { pathname: "/guests", search: "?q=ana", assign } });
  });

  it("sends JSON and returns the answer", async () => {
    const fetchMock = respond(200, { id: 1 });
    await expect(api("/api/v1/guests", { method: "POST", body: { name: "Ana" } })).resolves.toEqual({ id: 1 });
    expect(fetchMock).toHaveBeenCalledWith("/api/v1/guests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: '{"name":"Ana"}',
      cache: "no-store",
    });
  });

  it("reads without a body", async () => {
    const fetchMock = respond(200, []);
    await expect(listAll("tasks")).resolves.toEqual([]);
    expect(fetchMock).toHaveBeenCalledWith("/api/v1/tasks?offset=0&limit=1000", {
      method: "GET",
      headers: undefined,
      body: undefined,
      cache: "no-store",
    });
  });

  it("throws the server's message", async () => {
    respond(422, { detail: "Selected table does not exist" });
    await expect(api("/x")).rejects.toThrow("Selected table does not exist");
    respond(422, { detail: [{ msg: "name: Required" }, {}, { msg: "menu_type: Invalid" }] });
    await expect(api("/x")).rejects.toThrow("name: Required; menu_type: Invalid");
    respond(500, "<html>Bad gateway</html>", false);
    await expect(api("/x")).rejects.toThrow("The request could not be completed.");
  });

  it("sends a signed-out user to the login page and back", async () => {
    respond(401, { detail: "Authentication required" });
    await expect(api("/x")).rejects.toThrow("Authentication required");
    expect(assign).toHaveBeenCalledWith("/login?next=%2Fguests%3Fq%3Dana");
  });

  it("stays on the page for a 401 when asked to", async () => {
    respond(401, { detail: "Incorrect username or password" });
    await expect(api("/api/auth/login", { method: "POST", body: {}, redirectOn401: false })).rejects.toThrow();
    expect(assign).not.toHaveBeenCalled();
  });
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

describe("history summaries", () => {
  it("are shown as stored in English", () => {
    setCurrentLang("en");
    const summaries = [
      "Edited the event details",
      "Changed the wedding colours to blue",
      "Changed the guests' invitation",
      "Invited 1 guest to the church ceremony",
      "Invited 3 guests to the City Hall ceremony",
      "Added guest Ana with plus-one Mihai",
      "Added guest Ana",
      "Edited guest Ana",
      "Deleted guest Ana and plus-one Mihai",
      "Deleted guest Ana",
      "Paired Ana with Mihai",
      "Unpaired Ana from their plus-one",
      "Removed Ana from their table",
      "Seated Ana and Mihai at table 4",
      "Seated Ana at table 4",
      "Ana replied through their RSVP link: will attend; 2 children; brings plus-one Mihai Pop; left a message",
      "Ana replied through their RSVP link: will attend the ceremony only; removed plus-one Mihai Pop",
      "Ana replied through their RSVP link: can't attend; plus-one renamed to Dan Pop; removed their message",
      "Ana replied through their RSVP link: will attend; 1 child; something new",
      'Added venue "Hall"',
      'Edited task "Book the band"',
      'Deleted other expense "Rings"',
      "Something the client doesn't know",
    ];
    for (const summary of summaries) expect(translateSummary(summary)).toBe(summary);
    expect(translateSummary("Set RSVP of Ana to pending")).toBe("Set RSVP of Ana to Awaiting reply");
    expect(translateSummary("Added table 3")).toBe("Added Table 3");
    expect(translateSummary("Edited table 3 (Family)")).toBe("Edited Table 3 (Family)");
    expect(translateSummary("Deleted table 3 (Family); 1 guest unseated")).toBe(
      "Deleted Table 3 (Family); 1 guest unseated",
    );
  });

  it("don't hang on a long RSVP summary that matches no pattern", () => {
    // Many "; note" parts followed by a line break used to backtrack exponentially.
    const summary = `Ana replied through their RSVP link: will attend${"; a".repeat(40)}\n`;
    const started = performance.now();
    expect(translateSummary(summary)).toBe(summary);
    expect(performance.now() - started).toBeLessThan(500);
  });

  it("are translated to Romanian", () => {
    setCurrentLang("ro");
    expect(translateSummary("Set RSVP of Ana to pending")).toBe("Răspunsul lui Ana: În așteptare");
    expect(translateSummary("Invited 1 guest to the church ceremony")).not.toBe(
      "Invited 1 guest to the church ceremony",
    );
    expect(translateSummary("Invited 2 guests to the City Hall ceremony")).not.toBe(
      "Invited 2 guests to the City Hall ceremony",
    );
    expect(translateSummary("Ana replied through their RSVP link: can't attend; 2 children")).toMatch(
      /^Ana .*; 2 copii$/,
    );
    expect(translateSummary("Added table 3")).not.toBe("Added table 3");
    expect(translateSummary('Added photo/video "Studio"')).toMatch(/„Studio”$/);
    expect(translateSummary("Undid: Undid: Added guest Ana")).toMatch(/^Revocat: Revocat: .*Ana/);
    expect(translateSummary("Redid: Added guest Ana")).toMatch(/^Refăcut: .*Ana/);
  });
});

describe("resource screens", () => {
  it("are configured in both languages", () => {
    for (const lang of ["ro", "en"] as const) {
      setCurrentLang(lang);
      for (const key of resourceKeys) {
        const config = resource(key);
        expect(config.title, key).toBeTruthy();
        expect(config.fields.length, key).toBeGreaterThan(0);
        for (const field of config.fields) expect(field.label, `${key}.${field.name}`).toBeTruthy();
      }
    }
    setCurrentLang("en");
  });

  it("label fixed lists", () => {
    setCurrentLang("ro");
    expect(choices("menu_type")).toEqual([
      ["standard", "Standard"],
      ["vegetarian", "Vegetarian"],
    ]);
    expect(choiceLabel("guest_side", "groom")).toBe("Partea mirelui");
    expect(choiceLabel("guest_side", "nowhere")).toBe("nowhere");
    expect(choiceLabel("guest_side", null)).toBe("");
  });

  it("find and describe a guest's partner", () => {
    setCurrentLang("en");
    const guests = [
      aGuest({ id: 1, name: "Ana", guest_type: "friend", partner_id: 2 }),
      aGuest({ id: 2, name: "Mihai", guest_type: "friend", partner_id: null }),
      aGuest({ id: 3, name: "Maria", guest_type: "bride", partner_id: 4 }),
      aGuest({ id: 4, name: "Ion", guest_type: "groom", partner_id: null }),
      aGuest({ id: 5, name: "Dan", guest_type: "family", partner_id: null }),
    ];
    expect(findPartner(guests[0], guests)?.name).toBe("Mihai");
    expect(findPartner(guests[1], guests)?.name).toBe("Ana");
    expect(partnerLabel(guests[0], guests)).toBe("Comes with Mihai");
    expect(partnerLabel(guests[1], guests)).toBe("Comes with Ana");
    expect(partnerLabel(guests[2], guests)).toBe("Partner of Ion");
    expect(partnerLabel(guests[4], guests)).toBeNull();
    expect(isCouple("bride")).toBe(true);
    expect(isCouple("godparent")).toBe(false);
    expect(isSpecialGuest("godparent")).toBe(true);
    expect(isSpecialGuest("friend")).toBe(false);
  });
});

describe("the guest list's order and pages", () => {
  it("puts the bride, the groom and the godparents first and keeps the others' order", () => {
    const guests = (["friend", "godparent", "groom", "family", "godparent", "bride", "friend"] as const).map(
      (guest_type, index) => aGuest({ id: index + 1, guest_type }),
    );
    expect(weddingPartyFirst(guests).map(({ id }) => id)).toEqual([6, 3, 2, 5, 1, 4, 7]);
  });

  it("cuts a list into pages and stays inside it", () => {
    const list = Array.from({ length: 51 }, (_, index) => index + 1);
    expect(pageOf(list, 1, 25)).toMatchObject({ page: 1, pages: 3, from: 1, to: 25 });
    expect(pageOf(list, 3, 25)).toEqual({ items: [51], page: 3, pages: 3, from: 51, to: 51 });
    // The only guest of the last page was deleted.
    expect(pageOf(list.slice(0, 50), 3, 25)).toMatchObject({ page: 2, pages: 2, from: 26, to: 50 });
    expect(pageOf([], 1, 25)).toEqual({ items: [], page: 1, pages: 1, from: 0, to: 0 });
  });
});

describe("the page numbers under a list", () => {
  it("shows every page up to seven, then the ends and the pages around the current one", () => {
    expect(pageNumbers(2, 3)).toEqual([1, 2, 3]);
    expect(pageNumbers(7, 7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(pageNumbers(4, 12)).toEqual([1, 2, 3, 4, 5, null, 12]);
    expect(pageNumbers(5, 12)).toEqual([1, null, 4, 5, 6, null, 12]);
    expect(pageNumbers(9, 12)).toEqual([1, null, 8, 9, 10, 11, 12]);
  });
});

describe("receipt files", () => {
  it("knows photos, PDFs and Word documents by type or extension", () => {
    expect(kindOf({ name: "IMG_1.HEIC", type: "" })).toBe("photo");
    expect(kindOf({ name: "poza.avif", type: "image/avif" })).toBe("photo");
    expect(kindOf({ name: "bon.JPEG", type: "" })).toBe("photo");
    expect(kindOf({ name: "Contract.PDF", type: "" })).toBe("application/pdf");
    expect(kindOf({ name: "oferta.doc", type: "application/msword" })).toBe("application/msword");
    expect(kindOf({ name: "virus.exe", type: "application/octet-stream" })).toBeNull();
    expect(kindOf({ name: "script.svg", type: "image/svg+xml" })).toBeNull();
  });

  it("shrinks big photos to 2500 px and never enlarges", () => {
    expect(fitPhoto(4032, 3024)).toEqual({ width: 2500, height: 1875 });
    expect(fitPhoto(3000, 6000)).toEqual({ width: 1250, height: 2500 });
    expect(fitPhoto(800, 600)).toEqual({ width: 800, height: 600 });
  });

  it("matches new payments to their ids in the order they were added, not by date", () => {
    // The API lists payments by date: 12 was added first but paid later.
    expect(newPaymentIds([{ id: 13 }, { id: 5 }, { id: 12 }], [5, undefined, undefined])).toEqual([12, 13]);
  });
});
