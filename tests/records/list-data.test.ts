/** What a list's page gets to show, put together from the API's answers. */
import { afterEach, describe, expect, it } from "vitest";

import { answerWith } from "@/shared/client/api";
import { byUrgency, loadList } from "@/features/records/model/list-data";

import { aGuest, aTable, aTask, aVenue } from "../support/records";

let stop = () => {};
afterEach(() => stop());

/** Answers for the API: each list by its address. */
function serve(lists: Record<string, unknown>) {
  stop = answerWith(async (path) => lists[new URL(path, "http://app").pathname.replace("/api/v1/", "")] ?? []);
}

describe("the page of a list", () => {
  it("shows each guest with their plus-one and the number of their table", async () => {
    serve({
      guests: [
        aGuest({ id: 1, name: "Ana", partner_id: 2, table_id: 9 }),
        aGuest({ id: 2, name: "Dan", partner_id: 1, table_id: 8 }),
        aGuest({ id: 3, name: "Ion" }),
      ],
      tables: [aTable({ id: 9, table_number: 4 })],
    });
    const { records } = await loadList("guests");
    expect(records.map(({ partner_label }) => partner_label)).toEqual([
      expect.stringContaining("Dan"),
      expect.stringContaining("Ana"),
      null,
    ]);
    // A table deleted meanwhile is shown by what the guest has.
    expect(records.map(({ table_number }) => table_number)).toEqual([4, 8, null]);
  });

  it("has who a restaurant feeds, for the venues only", async () => {
    serve({
      overview: { venues: [aVenue({ id: 1 })], guests: [aGuest()], entertainments: [], "photo-videos": [] },
      event: { venue_id: 1, church: { venue_id: null }, city_hall: { venue_id: null } },
    });
    const venues = await loadList("venues");
    expect(venues.records).toHaveLength(1);
    expect(venues.party?.guests).toHaveLength(1);
    expect((await loadList("attires")).party).toBeUndefined();
  });

  it("puts open tasks first, the soonest due first", async () => {
    const tasks = [
      aTask({ id: 1, done: true, due_date: "2027-01-01" }),
      aTask({ id: 2 }),
      aTask({ id: 3, due_date: "2027-05-01" }),
      aTask({ id: 4, due_date: "2027-02-01" }),
    ];
    serve({ tasks });
    expect((await loadList("tasks")).records.map(({ id }) => id)).toEqual([4, 3, 2, 1]);
    expect(tasks.toSorted(byUrgency).map(({ id }) => id)).toEqual([4, 3, 2, 1]);
  });
});
