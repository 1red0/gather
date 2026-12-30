/** The history's entries in Romanian. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { translateSummary } from "@/features/history/model/history-text";
import { setCurrentLang } from "@/shared/i18n";

afterEach(() => {
  setCurrentLang("ro");
  vi.useRealTimers();
  vi.unstubAllGlobals();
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
      "Swapped the seats of Ana and Dan",
      "Ana replied through their RSVP link: will attend; 2 children; brings plus-one Mihai Pop; left a message",
      "Ana replied through their RSVP link: will attend the ceremony only; removed plus-one Mihai Pop",
      "Ana replied through their RSVP link: can't attend; plus-one renamed to Dan Pop; removed their message",
      "Ana replied through their RSVP link: will attend; 1 child; something new",
      "Ana replied through their RSVP link: can't attend; earlier answer: will attend",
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
    expect(translateSummary("Set RSVP of Ana to pending")).toBe("Răspuns pentru Ana: Fără răspuns");
    expect(translateSummary("Invited 1 guest to the church ceremony")).not.toBe(
      "Invited 1 guest to the church ceremony",
    );
    expect(translateSummary("Invited 2 guests to the City Hall ceremony")).not.toBe(
      "Invited 2 guests to the City Hall ceremony",
    );
    expect(translateSummary("Ana replied through their RSVP link: can't attend; 2 children")).toMatch(
      /^Ana .*; 2 copii$/,
    );
    expect(translateSummary("Ana replied through their RSVP link: will attend; earlier answer: can't attend")).toBe(
      "Ana a răspuns prin link: vine; răspunsul dinainte: nu poate veni",
    );
    expect(translateSummary("Added table 3")).not.toBe("Added table 3");
    expect(translateSummary('Added photo/video "Studio"')).toMatch(/„Studio”$/);
    expect(translateSummary("Undid: Undid: Added guest Ana")).toMatch(/^Revocat: Revocat: .*Ana/);
    expect(translateSummary("Redid: Added guest Ana")).toMatch(/^Refăcut: .*Ana/);
  });
});
