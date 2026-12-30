/** Adding a list of guests at once: all or none, once, and taken back in one go. */
import { beforeEach, describe, expect, it } from "vitest";

import { demoApi } from "@/features/demo/model/demo";
import { translateSummary } from "@/features/history/model/history-text";
import { SAVE_HEADER } from "@/shared/domain/weddings";
import { setCurrentLang } from "@/shared/i18n";
import { signIn } from "../support/accounts";
import { call, ok, refusedWith } from "../support/api";
import { history, lastChange, undo } from "../support/history";

beforeEach(signIn);

const one = (name: string, some: object = {}) => ({
  name,
  guest_type: "friend",
  guest_side: "bride",
  menu_type: "standard",
  ...some,
});
const LIST = {
  guests: [
    one("Ana Pop", { phone: "0722334455", children_count: 2, rsvp_status: "yes", notes: "alergie" }),
    one("Dan Ion", { guest_type: "family", partner: { name: "Eva  Ion", menu_type: "vegetarian" } }),
  ],
};
const guests = async () => (await ok("guests", "GET", { query: "limit=100" })) as unknown as object[];

describe("importing a list of guests", () => {
  it("adds everyone with their plus-ones, as one change", async () => {
    const { added, change_id } = await ok("guestImport", "POST", { body: LIST });
    expect(added).toBe(3);
    expect(await guests()).toMatchObject([
      {
        name: "Ana Pop",
        phone: "0722334455",
        children_menus: ["child", "child"],
        rsvp_status: "yes",
        notes: "alergie",
      },
      { name: "Dan Ion", guest_type: "family", plus_one: true },
      { name: "Eva Ion", guest_type: "family", menu_type: "vegetarian", guest_side: "bride" },
    ]);
    expect(await history()).toMatchObject([{ id: change_id, summary: "Imported 3 guests" }]);

    expect((await undo(change_id)).status).toBe(200);
    expect(await guests()).toEqual([]);
  });

  it("adds nobody when one of them is refused", async () => {
    const wrong = { guests: [one("Ana Pop"), one("Dan Ion", { phone: "12" })] };
    expect((await call("guestImport", "POST", { body: wrong })).status).toBe(422);
    expect(
      (await call("guestImport", "POST", { body: { guests: [one("Ana", { guest_type: "bride" })] } })).status,
    ).toBe(422);
    expect(await guests()).toEqual([]);
  });

  it("adds them once when the list is sent again after its answer got lost", async () => {
    const sent = { body: LIST, headers: { [SAVE_HEADER]: "one-open-list-0001" } };
    await ok("guestImport", "POST", sent);
    expect(await call("guestImport", "POST", sent)).toEqual({
      status: 409,
      body: refusedWith("savedBefore", { id: 0 }),
    });
    expect(await guests()).toHaveLength(3);
  });

  it("seats godparents at the wedding table, made for them", async () => {
    const godparents = one("Ion Dinu", {
      guest_type: "godparent",
      partner: { name: "Mara Dinu", menu_type: "standard" },
    });
    await ok("guestImport", "POST", { body: { guests: [godparents] } });
    const [table] = (await ok("tables", "GET")) as unknown as object[];
    expect(table).toMatchObject({ table_type: "wedding_party", occupied: 2 });
  });

  it("is told in the history in the reader's language", async () => {
    setCurrentLang("ro");
    await ok("guestImport", "POST", { body: LIST });
    expect(translateSummary((await lastChange()).summary)).toBe("3 invitați importați dintr-o listă");
    expect(translateSummary("Imported 1 guest")).toBe("1 invitat importat dintr-o listă");
  });

  it("works in the demo too, with godparents and undo", async () => {
    const demo = demoApi();
    const before = (await demo("/api/v1/guests", "GET", undefined)) as object[];
    const body = { guests: [...LIST.guests, one("Radu Luca", { guest_type: "godparent" })] };
    const answer = (await demo("/api/v1/guests/import", "POST", body)) as { added: number; change_id: number };
    expect(answer.added).toBe(4);
    const after = (await demo("/api/v1/guests", "GET", undefined)) as Array<{ name: string }>;
    expect(after).toHaveLength(before.length + 4);
    expect(after.find(({ name }) => name === "Radu Luca")).toMatchObject({ rsvp_status: "yes" });
    await demo(`/api/v1/history/${answer.change_id}/undo`, "POST", undefined);
    expect(await demo("/api/v1/guests", "GET", undefined)).toHaveLength(before.length);
  });
});
