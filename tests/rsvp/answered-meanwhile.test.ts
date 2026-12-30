/** Two people with the same link: the second is told of the first's answer instead of erasing it. */
import { beforeEach, describe, expect, it } from "vitest";

import { signIn } from "../support/accounts";
import { addGuest, answerLink, getGuest, linkFor, openLink, weddingPartyTable } from "../support/guests";
import { lastChange } from "../support/history";

beforeEach(signIn);

const YES = { status: "yes", plus_one: { name: "Prima Persoana", menu_type: "standard" }, message: "Venim!" };

describe("an answer to a link someone else answered meanwhile", () => {
  it("is refused and changes nothing", async () => {
    const guest = await addGuest({ name: "Radu Pop" });
    const token = await linkFor(guest.id);
    const seen = (await openLink(token)).responded_at;
    expect((await answerLink(token, { ...YES, seen_responded_at: seen })).status).toBe(200);

    const second = await answerLink(token, { status: "no", plus_one: null, message: null, seen_responded_at: seen });
    expect(second.status).toBe(409);
    expect(second.body.refusals).toEqual([expect.objectContaining({ code: "rsvpAnsweredMeanwhile" })]);
    expect(await openLink(token)).toMatchObject({ message: "Venim!", plus_one: { name: "Prima Persoana" } });
    expect(await getGuest(guest.id)).toMatchObject({ rsvp_status: "yes" });
  });

  it("replaces it once they have seen it, and the history says what it was", async () => {
    const guest = await addGuest({ name: "Radu Pop" });
    const token = await linkFor(guest.id);
    await answerLink(token, { ...YES, seen_responded_at: null });
    const seen = (await openLink(token)).responded_at;
    const second = await answerLink(token, { status: "no", plus_one: null, seen_responded_at: seen });
    expect(second.status).toBe(200);
    expect(await getGuest(guest.id)).toMatchObject({ rsvp_status: "no" });
    expect((await lastChange()).summary).toMatch(/can't attend; .*earlier answer: will attend$/);
  });

  it("is taken when the couple cleared the answer they saw", async () => {
    const guest = await addGuest({ name: "Radu Pop" });
    const token = await linkFor(guest.id);
    expect((await answerLink(token, { status: "yes", seen_responded_at: 1 })).status).toBe(200);
  });
});

describe("the couple's names on a link", () => {
  const couple = () =>
    addGuest({
      name: "Maria Ionescu",
      guest_type: "bride",
      guest_side: "none",
      plus_one: true,
      partner: { name: "Andrei Popa", menu_type: "standard" },
    });

  it("come from the guest list while no invitation was written", async () => {
    const guest = await addGuest({ name: "Radu Pop" });
    const token = await linkFor(guest.id);
    expect(await openLink(token)).toMatchObject({ card: null, couple: null });
    await weddingPartyTable();
    await couple();
    expect(await openLink(token)).toMatchObject({ card: null, couple: "Maria Ionescu & Andrei Popa" });
  });
});
