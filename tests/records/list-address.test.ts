/** What is chosen of a list, in the page's address and back. */
import { describe, expect, it } from "vitest";

import { addressOf, listIn } from "@/features/records/model/list-address";
import { EVERYTHING } from "@/features/records/model/list-view";
import { resource } from "@/features/records/model/resources";

const guests = resource("guests");

describe("a list in the address", () => {
  it("says nothing for the whole list", () => {
    expect(addressOf({ choice: EVERYTHING, page: 1 }, guests)).toBe("");
    expect(listIn("", guests)).toEqual({ choice: EVERYTHING, page: 1 });
  });

  it("comes back as it was", () => {
    const shown = {
      choice: {
        search: "Ștefan & 0722",
        category: "",
        filters: { rsvp_status: "pending" },
        sort: { field: "name", dir: "desc" as const },
      },
      page: 3,
    };
    expect(listIn(addressOf(shown, guests), guests)).toEqual(shown);
  });

  it("keeps what was typed after the #, which the server never gets", () => {
    const address = addressOf(
      { choice: { ...EVERYTHING, search: "Pop", filters: { rsvp_status: "no" } }, page: 1 },
      guests,
    );
    expect(address).toBe("?rsvp_status=no#search=Pop");
  });

  it("keeps whose tasks are shown after the # too", () => {
    const tasks = resource("tasks");
    const shown = { choice: { ...EVERYTHING, filters: { assignee: "is:ana" } }, page: 1 };
    expect(addressOf(shown, tasks)).toBe("#assignee=is%3Aana");
    expect(listIn("#assignee=is%3Aana", tasks)).toEqual(shown);
  });

  it("leaves out what the list doesn't have", () => {
    expect(listIn("?colour=red&sort=-salary&page=-2", guests)).toEqual({ choice: EVERYTHING, page: 1 });
  });

  it("names the part of the to-do list and the type of an expense", () => {
    const tasks = resource("tasks");
    expect(addressOf({ choice: { ...EVERYTHING, category: "late" }, page: 1 }, tasks)).toBe("?show=late");
    expect(listIn("?show=done", tasks).choice.category).toBe("done");
    expect(listIn("?category=rings", resource("other-expenses")).choice.category).toBe("rings");
  });
});
