/** Plus-ones a guest names on their RSVP link: added to the list, and removed again when they change their mind. */
import { beforeEach, describe, expect, it } from "vitest";
import { call, cookieJar } from "../support/api";
import { signIn } from "../support/accounts";
import { type Rec, addGuest, getGuest, allGuests, patchGuest, linkFor, openLink, answerLink } from "../support/guests";
import { lastChange } from "../support/history";

beforeEach(signIn);

describe("plus-ones named on the RSVP link", () => {
  it("adds the plus-one to the list, linked to their guest, and removes them again", async () => {
    const table = (await call("tables", "POST", { body: { table_type: "guests" } })).body as Rec;
    const mara = await addGuest({ name: "Mara Pop", guest_side: "groom", guest_type: "family", table_id: table.id });
    const token = await linkFor(mara.id);
    expect(await openLink(token)).toMatchObject({ plus_one_allowed: true, plus_one: null });

    // A full name is needed.
    expect((await answerLink(token, { status: "yes", plus_one: { name: "Vlad", menu_type: "standard" } })).status).toBe(
      422,
    );
    expect((await answerLink(token, { status: "yes", plus_one: { name: "  ", menu_type: "standard" } })).status).toBe(
      422,
    );

    let result = await answerLink(token, {
      status: "yes",
      plus_one: { name: "Vlad Ionescu", menu_type: "vegetarian" },
    });
    expect(result.status, JSON.stringify(result.body)).toBe(200);
    // The plus-one is not greeted on the invitation, but shown as theirs.
    expect((result.body.guests as Rec[]).map((guest) => guest.name)).toEqual(["Mara Pop"]);
    const plusOne = result.body.plus_one as Rec;
    expect(plusOne).toMatchObject({ name: "Vlad Ionescu", menu_type: "vegetarian" });
    expect(await getGuest(plusOne.id)).toMatchObject({
      name: "Vlad Ionescu",
      menu_type: "vegetarian",
      guest_type: "family",
      guest_side: "groom",
      table_id: table.id,
      rsvp_status: "yes",
      added_by_rsvp: true,
      plus_one: false,
      partner_id: null,
    });
    expect(await getGuest(mara.id)).toMatchObject({ partner_id: plusOne.id, plus_one: true, rsvp_status: "yes" });
    expect((await lastChange()).summary).toBe(
      "Mara Pop replied through their RSVP link: will attend; brings plus-one Vlad Ionescu",
    );

    // Changing the name or menu keeps the same guest.
    result = await answerLink(token, { status: "yes", plus_one: { name: "Vlad Ionescu-Pop", menu_type: "standard" } });
    expect(result.body.plus_one).toMatchObject({ id: plusOne.id, name: "Vlad Ionescu-Pop", menu_type: "standard" });
    expect((await allGuests()).length).toBe(2);

    // Left out, nothing changes.
    expect((await answerLink(token, { status: "yes" })).body.plus_one).toMatchObject({ id: plusOne.id });

    // Coming alone: the plus-one leaves the list.
    result = await answerLink(token, { status: "yes", plus_one: null });
    expect(result.body).toMatchObject({ plus_one: null });
    expect((await call("guest", "GET", { params: { id: String(plusOne.id) } })).status).toBe(404);
    expect(await getGuest(mara.id)).toMatchObject({ partner_id: null, plus_one: false });
    expect((await lastChange()).summary).toBe(
      "Mara Pop replied through their RSVP link: will attend; removed plus-one (deleted guest)",
    );

    // Added again, then not coming at all: removed too.
    await answerLink(token, { status: "yes", plus_one: { name: "Ion Ionescu", menu_type: "standard" } });
    expect((await allGuests()).length).toBe(2);
    result = await answerLink(token, { status: "no", plus_one: { name: "Ion Ionescu", menu_type: "standard" } });
    expect(result.status).toBe(200);
    expect(result.body.plus_one).toBeNull();
    expect((await allGuests()).map((guest) => guest.name)).toEqual(["Mara Pop"]);
  });

  it("is offered to every single guest, and to a guest invited with a partner only when coming alone", async () => {
    const solo = await addGuest({ name: "Solo Guest" });
    let token = await linkFor(solo.id);
    expect(await openLink(token)).toMatchObject({ plus_one_allowed: true });
    expect((await answerLink(token, { status: "yes", plus_one: null })).status).toBe(200);
    expect(
      (await answerLink(token, { status: "yes", plus_one: { name: "Some One", menu_type: "standard" } })).status,
    ).toBe(200);

    // A guest invited with a partner brings someone else only when the partner stays home.
    const dan = await addGuest({
      name: "Dan Ion",
      plus_one: true,
      partner: { name: "Ioana Ion", menu_type: "standard" },
    });
    token = await linkFor(dan.id);
    const invitation = await openLink(token);
    expect(invitation).toMatchObject({ plus_one_allowed: true, plus_one: null });
    expect((invitation.guests as Rec[]).length).toBe(2);
    const refused = await answerLink(token, { status: "yes", plus_one: { name: "Some One", menu_type: "standard" } });
    expect(refused.status).toBe(422);
    expect(refused.body).toMatchObject({ detail: "Only a guest who comes alone can bring a plus-one" });
    // An empty answer never removes a partner the couple added.
    await answerLink(token, { status: "yes", plus_one: null });
    expect(await getGuest(dan.id)).toMatchObject({ partner_id: dan.partner_id });
  });

  it("comes along to the ceremonies with their guest, with the same answers", async () => {
    const church = (await call("venues", "POST", { body: { name: "St. Nicholas", venue_type: "church" } })).body as Rec;
    await call("event", "PUT", {
      body: {
        event_date: "2027-09-11",
        event_time: "17:00",
        venue_id: null,
        church_venue_id: church.id,
        church_date: null,
        church_time: "13:00",
        city_hall_venue_id: null,
        city_hall_date: null,
        city_hall_time: null,
      },
    });
    const mara = await addGuest({ name: "Mara Pop", attends_church: true });
    const token = await linkFor(mara.id);
    const result = await answerLink(token, {
      status: "yes",
      ceremonies: { church: "no" },
      plus_one: { name: "Vlad Ionescu", menu_type: "standard" },
    });
    expect(result.status, JSON.stringify(result.body)).toBe(200);
    const plusOneId = (result.body.plus_one as Rec).id;
    expect(await getGuest(plusOneId)).toMatchObject({ attends_church: true, church_answer: "no" });
    expect(await getGuest(mara.id)).toMatchObject({ attends_church: true, church_answer: "no" });
  });

  it("can be undone from the history, and an unlinked one becomes an ordinary guest", async () => {
    const mara = await addGuest({ name: "Mara Pop" });
    const token = await linkFor(mara.id);
    const result = await answerLink(token, {
      status: "yes",
      plus_one: { name: "Vlad Ionescu", menu_type: "standard" },
    });
    const plusOneId = (result.body.plus_one as Rec).id;

    const entry = await lastChange();
    expect((await call("undo", "POST", { params: { id: String(entry.id) } })).status).toBe(200);
    expect((await allGuests()).map((guest) => guest.name)).toEqual(["Mara Pop"]);
    expect(await getGuest(mara.id)).toMatchObject({ partner_id: null, rsvp_status: "pending" });

    // Named again, then unlinked by the couple: the plus-one stays as a guest of their own.
    const again = await answerLink(token, { status: "yes", plus_one: { name: "Vlad Ionescu", menu_type: "standard" } });
    const vladId = (again.body.plus_one as Rec).id;
    expect(vladId).not.toBe(plusOneId);
    expect((await call("guestPartner", "DELETE", { params: { id: String(mara.id) } })).status).toBe(200);
    expect(await getGuest(vladId)).toMatchObject({ added_by_rsvp: false });
    expect(await openLink(token)).toMatchObject({ plus_one: null });
  });

  it("is deleted along with their guest", async () => {
    const mara = await addGuest({ name: "Mara Pop" });
    const token = await linkFor(mara.id);
    await answerLink(token, { status: "yes", plus_one: { name: "Vlad Ionescu", menu_type: "standard" } });
    expect((await call("guest", "DELETE", { params: { id: String(mara.id) } })).status).toBe(200);
    expect(await allGuests()).toEqual([]);
  });

  it("can't be added once answers are closed", async () => {
    // 30 days before the wedding the link stops taking answers.
    const setDate = (days: number) =>
      call("event", "PUT", {
        body: {
          event_date: new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10),
          event_time: null,
          venue_id: null,
          church_venue_id: null,
          church_date: null,
          church_time: null,
          city_hall_venue_id: null,
          city_hall_date: null,
          city_hall_time: null,
        },
      });
    await setDate(60);
    const mara = await addGuest({ name: "Mara Pop" });
    const token = await linkFor(mara.id);
    expect((await answerLink(token, { status: "yes" })).status).toBe(200);
    await setDate(1);
    expect(
      (await answerLink(token, { status: "yes", plus_one: { name: "Vlad Ionescu", menu_type: "standard" } })).status,
    ).toBe(409);
    expect((await allGuests()).length).toBe(1);
  });

  it("needs a session to change the children count", async () => {
    const mara = await addGuest({ name: "Mara Pop" });
    cookieJar.clear();
    expect((await patchGuest(mara.id, { children_count: 1 })).status).toBe(401);
  });
});
