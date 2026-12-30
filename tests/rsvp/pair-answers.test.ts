/**
 * On an RSVP link each person invited answers for themselves: both come, one
 * of them (alone, or with another plus-one named there), or nobody.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { call } from "../support/api";
import { signIn } from "../support/accounts";
import { type Rec, getGuest, allGuests, linkFor, openLink, answerLink } from "../support/guests";
import { plusOne, setUp } from "./invited-pair";
import { itemAt } from "@/shared/item-at";

beforeEach(signIn);

const guestExists = async (id: number) => (await call("guest", "GET", { params: { id: String(id) } })).status === 200;

const lastEntry = async () =>
  itemAt((await call("history", "GET", { query: "limit=1" })).body as Array<{ id: number; summary: string }>, 0);

describe("an RSVP link for a pair", () => {
  it("lets one come alone: the other is unlinked, marked no and stays on the link", async () => {
    const { dan, ioana, table, token } = await setUp();
    const result = await answerLink(token, { status: "yes", coming: [dan] });
    expect(result.status, JSON.stringify(result.body)).toBe(200);
    expect(result.body).toMatchObject({
      plus_one_allowed: true,
      plus_one: null,
      ceremony_answers: { church: "yes" },
      guests: [
        { id: dan, rsvp_status: "yes" },
        { id: ioana, rsvp_status: "no" },
      ],
    });
    expect(await getGuest(dan)).toMatchObject({
      partner_id: null,
      plus_one: false,
      rsvp_status: "yes",
      church_answer: "yes",
      rsvp_group_id: null,
    });
    // Kept on the list and at the table, as when the couple sets "no" by hand.
    expect(await getGuest(ioana)).toMatchObject({
      partner_id: null,
      rsvp_status: "no",
      church_answer: "no",
      rsvp_group_id: dan,
      table_id: table,
      added_by_rsvp: false,
    });
    expect((await getGuest(ioana)).rsvp_responded_at).not.toBeNull();
    expect((await lastEntry()).summary).toBe(
      "Dan Ion replied through their RSVP link: will attend; Ioana Ion can't attend",
    );
    // Her link is still the pair's link.
    expect(await linkFor(ioana)).toBe(token);
    expect((await openLink(token)).guests).toHaveLength(2);
  });

  it("lets the one who comes alone bring someone else, and the other bring their own instead", async () => {
    const { dan, ioana, table, token } = await setUp();
    let result = await answerLink(token, { status: "yes", coming: [dan], plus_one: plusOne("Vlad Pop") });
    expect(result.status, JSON.stringify(result.body)).toBe(200);
    const vlad = result.body.plus_one as Rec;
    expect(vlad).toMatchObject({ name: "Vlad Pop", with_guest_id: dan });
    expect((result.body.guests as Rec[]).map((guest) => guest.id)).toEqual([dan, ioana]);
    expect(await getGuest(dan)).toMatchObject({ partner_id: vlad.id, rsvp_status: "yes" });
    expect(await getGuest(vlad.id)).toMatchObject({
      added_by_rsvp: true,
      rsvp_status: "yes",
      table_id: table,
      attends_church: true,
      church_answer: "yes",
    });
    expect(await getGuest(ioana)).toMatchObject({ partner_id: null, rsvp_status: "no", rsvp_group_id: dan });
    expect((await lastEntry()).summary).toBe(
      "Dan Ion replied through their RSVP link: will attend; Ioana Ion can't attend; brings plus-one Vlad Pop",
    );

    // Now Ioana comes with Mihai, without Dan: Vlad leaves the list, Dan is a no.
    result = await answerLink(token, { status: "yes", coming: [ioana], plus_one: plusOne("Mihai Radu") });
    expect(result.status, JSON.stringify(result.body)).toBe(200);
    const mihai = result.body.plus_one as Rec;
    expect(mihai).toMatchObject({ name: "Mihai Radu", with_guest_id: ioana });
    expect(await guestExists(vlad.id)).toBe(false);
    expect(await getGuest(dan)).toMatchObject({
      partner_id: null,
      plus_one: false,
      rsvp_status: "no",
      church_answer: "no",
      rsvp_token: token,
    });
    expect(await getGuest(ioana)).toMatchObject({
      partner_id: mihai.id,
      plus_one: true,
      rsvp_status: "yes",
      rsvp_group_id: dan,
    });
    expect(await getGuest(mihai.id)).toMatchObject({ added_by_rsvp: true, rsvp_status: "yes", table_id: table });
    expect((await lastEntry()).summary).toBe(
      "Ioana Ion replied through their RSVP link: will attend; Dan Ion can't attend; removed plus-one (deleted guest); brings plus-one Mihai Radu",
    );
    // Her plus-one is renamed in place, and the link opens with both of them.
    result = await answerLink(token, { status: "yes", coming: [ioana], plus_one: plusOne("Mihai Radu-Pop") });
    expect(result.body.plus_one).toMatchObject({ id: mihai.id, name: "Mihai Radu-Pop" });
    expect(await linkFor(mihai.id)).toBe(token);
    expect((await allGuests()).map((guest) => guest.name).sort()).toEqual(["Dan Ion", "Ioana Ion", "Mihai Radu-Pop"]);
  });

  it("links the pair again when both come, and drops the plus-one named on the link", async () => {
    const { dan, ioana, token } = await setUp();
    const first = await answerLink(token, { status: "yes", coming: [ioana], plus_one: plusOne("Mihai Radu") });
    const mihai = (first.body.plus_one as Rec).id;

    const result = await answerLink(token, { status: "yes" });
    expect(result.status, JSON.stringify(result.body)).toBe(200);
    expect(result.body).toMatchObject({
      plus_one: null,
      guests: [
        { id: dan, rsvp_status: "yes" },
        { id: ioana, rsvp_status: "yes" },
      ],
    });
    expect(await guestExists(mihai)).toBe(false);
    expect(await getGuest(dan)).toMatchObject({ partner_id: ioana, plus_one: true, rsvp_status: "yes" });
    expect(await getGuest(ioana)).toMatchObject({
      partner_id: null,
      rsvp_status: "yes",
      church_answer: "yes",
      rsvp_group_id: null,
    });
    expect((await lastEntry()).summary).toBe(
      "Dan Ion replied through their RSVP link: will attend; removed plus-one (deleted guest); Dan Ion and Ioana Ion come together",
    );
  });

  it("marks everyone no when nobody comes, keeping the couple's pairing", async () => {
    const { dan, ioana, token } = await setUp();
    await answerLink(token, { status: "yes", coming: [dan], plus_one: plusOne("Vlad Pop"), children: 2 });
    const result = await answerLink(token, { status: "yes", coming: [] });
    expect(result.status, JSON.stringify(result.body)).toBe(200);
    expect(result.body).toMatchObject({
      plus_one: null,
      children_count: 0,
      guests: [{ rsvp_status: "no" }, { rsvp_status: "no" }],
    });
    expect((await allGuests()).length).toBe(2);
    expect(await getGuest(dan)).toMatchObject({ rsvp_status: "no", church_answer: "no", partner_id: null });
    expect(await getGuest(ioana)).toMatchObject({ rsvp_status: "no", church_answer: "no", rsvp_group_id: dan });
    expect((await lastEntry()).summary).toBe(
      "Dan Ion replied through their RSVP link: can't attend; removed plus-one (deleted guest); earlier answer: will attend",
    );

    // A pair still linked stays linked when neither comes.
    const other = (
      await call("guests", "POST", {
        body: {
          name: "Ana Pop",
          guest_side: "groom",
          guest_type: "family",
          menu_type: "standard",
          plus_one: true,
          partner: { name: "Radu Pop", menu_type: "standard" },
        },
      })
    ).body as Rec;
    expect((await answerLink(await linkFor(other.id), { status: "yes", coming: [] })).status).toBe(200);
    expect(await getGuest(other.id)).toMatchObject({ partner_id: other.partner_id, rsvp_status: "no" });
  });

  it("refuses guests who are not on the invitation, and a plus-one when both come", async () => {
    const { dan, ioana, token } = await setUp();
    const stranger = (
      await call("guests", "POST", {
        body: { name: "Ana Pop", guest_side: "groom", guest_type: "family", menu_type: "standard" },
      })
    ).body as Rec;
    let refused = await answerLink(token, { status: "yes", coming: [dan, stranger.id] });
    expect(refused.status).toBe(422);
    expect(refused.body).toMatchObject({ detail: "Some of these guests are not on this invitation" });
    refused = await answerLink(token, { status: "yes", coming: [dan, ioana], plus_one: plusOne("Vlad Pop") });
    expect(refused.status).toBe(422);
    expect(refused.body).toMatchObject({ detail: "Only a guest who comes alone can bring a plus-one" });
    expect((await answerLink(token, { status: "yes", coming: ["x"] })).status).toBe(422);
    // Nothing changed.
    expect(await getGuest(dan)).toMatchObject({ partner_id: ioana, rsvp_status: "pending" });
  });

  it("keeps the children on the first guest who comes", async () => {
    const { dan, ioana, token } = await setUp();
    await answerLink(token, { status: "yes", children: 2 });
    expect(await getGuest(dan)).toMatchObject({ children_count: 2 });

    // Dan stays home: the children come with Ioana, without being asked again.
    let result = await answerLink(token, { status: "yes", coming: [ioana] });
    expect(result.body).toMatchObject({ children_count: 2 });
    expect(await getGuest(dan)).toMatchObject({ children_count: 0 });
    expect(await getGuest(ioana)).toMatchObject({ children_count: 2 });

    // Both come again: back on Dan, who holds the link.
    result = await answerLink(token, { status: "yes", children: 1 });
    expect(result.body).toMatchObject({ children_count: 1 });
    expect(await getGuest(dan)).toMatchObject({ children_count: 1 });
    expect(await getGuest(ioana)).toMatchObject({ children_count: 0 });

    // Nobody comes: no children either.
    result = await answerLink(token, { status: "no" });
    expect(result.body).toMatchObject({ children_count: 0 });
  });

  it("says who comes when the one who comes goes only to the ceremony", async () => {
    const { dan, ioana, token } = await setUp();
    expect(((await openLink(token)).guests as Rec[]).map((guest) => guest.coming)).toEqual([true, true]);

    const result = await answerLink(token, { status: "no", coming: [dan], ceremonies: { church: "yes" } });
    expect(result.status, JSON.stringify(result.body)).toBe(200);
    expect(result.body).toMatchObject({
      ceremony_answers: { church: "yes" },
      guests: [
        { id: dan, rsvp_status: "no", coming: true },
        { id: ioana, rsvp_status: "no", coming: false },
      ],
    });

    await answerLink(token, { status: "no", coming: [] });
    expect(((await openLink(token)).guests as Rec[]).map((guest) => guest.coming)).toEqual([false, false]);
  });

  it("can be undone from the history", async () => {
    const { dan, ioana, token } = await setUp();
    await answerLink(token, { status: "yes" });
    const result = await answerLink(token, { status: "yes", coming: [ioana], plus_one: plusOne("Mihai Radu") });
    const mihai = (result.body.plus_one as Rec).id;

    expect((await call("undo", "POST", { params: { id: String((await lastEntry()).id) } })).status).toBe(200);
    expect(await guestExists(mihai)).toBe(false);
    expect(await getGuest(dan)).toMatchObject({
      partner_id: ioana,
      plus_one: true,
      rsvp_status: "yes",
      church_answer: "yes",
    });
    expect(await getGuest(ioana)).toMatchObject({ partner_id: null, rsvp_status: "yes", rsvp_group_id: null });
    expect(await openLink(token)).toMatchObject({ plus_one: null, guests: [{ id: dan }, { id: ioana }] });
  });
});
