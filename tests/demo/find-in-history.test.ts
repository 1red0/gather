/** The demo's history is searched as the app's is. */
import { beforeEach, describe, expect, it } from "vitest";
import { demoApi } from "@/features/demo/model/demo";

let api: ReturnType<typeof demoApi>;

interface Entry {
  actor: string;
  entity: string;
  summary: string;
}

const found = async (query: string) => (await api(`/api/v1/history?${query}`, "GET", undefined)) as Entry[];

beforeEach(() => {
  api = demoApi();
});

describe("the demo's history", () => {
  it("is narrowed by who, what and name", async () => {
    const all = await found("");
    const people = (await api("/api/v1/history/people", "GET", undefined)) as string[];
    expect(people).toEqual(
      [...new Set(all.map(({ actor }) => actor))].sort((left, right) => left.localeCompare(right)),
    );
    for (const actor of people)
      expect(await found(`actor=${encodeURIComponent(actor)}`)).toEqual(all.filter((entry) => entry.actor === actor));

    const answers = await found("about=answers");
    expect(answers.length).toBeGreaterThan(0);
    expect(answers.every(({ actor }) => actor === "RSVP link")).toBe(true);
    expect((await found("about=guests")).some(({ actor }) => actor === "RSVP link")).toBe(false);
    expect(await found("q=nobody+at+all")).toEqual([]);
  });

  it("shows one guest's own", async () => {
    const guests = (await api("/api/v1/guests", "GET", undefined)) as Array<{ id: number; name: string }>;
    const cosmin = guests.find(({ name }) => name === "Cosmin Albu")!;
    await api(`/api/v1/guests/${cosmin.id}`, "PATCH", { notes: "Vine cu trenul" });
    const theirs = await found(`guest=${cosmin.id}`);
    expect(theirs[0]?.summary).toBe("Edited guest Cosmin Albu");
    expect((await found("q=cosmin"))[0]).toEqual(theirs[0]);
  });
});
