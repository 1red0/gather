/** Finding a change in the history: by name, by who made it, by what it is about, and one guest's own. */
import { beforeEach, describe, expect, it } from "vitest";
import { at, call, ok } from "../support/api";
import { signIn, TEST_USER } from "../support/accounts";
import { addGuest, answerLink, linkFor, patchGuest } from "../support/guests";
import { history } from "../support/history";

beforeEach(signIn);

const found = async (asked: Record<string, string>) => (await history(asked)).map(({ summary }) => summary);

describe("the history, searched", () => {
  it("finds a name without its diacritics, wherever the words are", async () => {
    await addGuest({ name: "Ștefania Mureșan" });
    await addGuest({ name: "Ion Pop" });
    expect(await found({ q: "muresan stefania" })).toEqual(["Added guest Ștefania Mureșan"]);
    expect(await found({ q: "nobody" })).toEqual([]);
  });

  it("finds the changes whose words don't name the guest they touched", async () => {
    const table = await ok("tables", "POST", { body: { table_type: "guests", capacity: 8 } });
    const [ana, ion] = [await addGuest({ name: "Ana Dobre" }), await addGuest({ name: "Ion Pop" })];
    await patchGuest(ana.id, { name: "Ana Marin" });
    await patchGuest(ion.id, { table_id: table.id });
    // Under her name of today, what was written under the old one too.
    expect(await found({ q: "marin" })).toContain("Added guest Ana Dobre");
    expect(await found({ q: "marin" })).not.toContain("Added guest Ion Pop");
  });

  it("gives what was found page by page, newest first", async () => {
    for (const name of ["Ana Unu", "Ana Doi", "Ana Trei"]) await addGuest({ name });
    expect(await found({ q: "ana", limit: "2" })).toEqual(["Added guest Ana Trei", "Added guest Ana Doi"]);
    expect(await found({ q: "ana", limit: "2", offset: "2" })).toEqual(["Added guest Ana Unu"]);
  });

  it("tells the guests' answers from the couple's changes", async () => {
    const { id } = await addGuest({ name: "Ana Dobre" });
    expect((await answerLink(await linkFor(id), { status: "yes" })).status).toBe(200);
    await ok("attires", "POST", { body: { attire_type: "bride", price: 10 } });

    const answers = await found({ about: "answers" });
    expect(answers).toHaveLength(1);
    expect(await found({ actor: "RSVP link" })).toEqual(answers);
    const byCouple = await found({ about: "guests" });
    expect(byCouple).toContain("Added guest Ana Dobre");
    expect(byCouple).not.toContain(answers[0]);
    expect(await found({ about: "money" })).toEqual(['Added attire "other (bride)"']);
    expect((await ok("historyPeople", "GET")) as unknown).toEqual(["RSVP link", TEST_USER.username].sort());
  });

  it("shows one guest's own, and not of a guest whose number starts the same", async () => {
    const guests = [];
    for (let n = 0; n < 11; n++) guests.push(await addGuest({ name: `Guest ${n}` }));
    const [first] = guests;
    expect(await found({ guest: String(first?.id) })).toEqual(["Added guest Guest 0"]);
  });

  it("refuses a filter that isn't one", async () => {
    expect((await call("history", "GET", { query: "about=weather" })).status).toBe(422);
    expect((await call("history", "GET", { query: "guest=me" })).status).toBe(422);
  });

  it("is of the open wedding only", async () => {
    await addGuest({ name: "Ana Dobre" });
    const other = await ok("weddings", "POST", { body: { name: "Another" } });
    await call("openWedding", "POST", at(Number(other.id)));
    expect(await found({ q: "ana" })).toEqual([]);
    expect((await ok("historyPeople", "GET")) as unknown).not.toContain("RSVP link");
  });
});
