/** Two people of a pair who answered differently, in the couple's planner. */
import { beforeEach, describe, expect, it } from "vitest";
import { aGuest } from "../support/records";
import { call } from "../support/api";
import { signIn } from "../support/accounts";
import { type Rec, getGuest, linkFor, openLink, answerLink } from "../support/guests";
import { plusOne, setUp } from "./invited-pair";

beforeEach(signIn);

describe("guests who answered apart from their pair", () => {
  it("leave the link when the couple pairs them with someone else", async () => {
    const { dan, ioana, token } = await setUp();
    await answerLink(token, { status: "yes", coming: [dan] });
    const radu = (
      await call("guests", "POST", {
        body: { name: "Radu Pop", guest_side: "groom", guest_type: "friend", menu_type: "standard" },
      })
    ).body as Rec;
    const paired = await call("guestPartner", "PATCH", {
      params: { id: String(ioana) },
      body: { partner_guest_id: radu.id },
    });
    expect(paired.status, JSON.stringify(paired.body)).toBe(200);

    expect(await getGuest(ioana)).toMatchObject({ partner_id: radu.id, rsvp_group_id: null });
    // Dan's link no longer opens for Ioana, nor for Radu.
    expect(((await openLink(token)).guests as Rec[]).map((guest) => guest.id)).toEqual([dan]);
    expect(await linkFor(ioana)).not.toBe(token);
  });

  it("don't bring a partner the couple paired them with onto the link", async () => {
    const { dan, ioana, token } = await setUp();
    await answerLink(token, { status: "yes", coming: [dan] });
    const radu = (
      await call("guests", "POST", {
        body: { name: "Radu Pop", guest_side: "groom", guest_type: "friend", menu_type: "standard" },
      })
    ).body as Rec;
    // Even if the group were left behind (an older pairing), Radu is not on Dan's link.
    const { getDb } = await import("@/server/db");
    await (
      await getDb()
    )
      .updateTable("guests")
      .set({ partner_id: radu.id, plus_one: 1 })
      .where("id", "=", ioana)
      .execute();
    const ids = ((await openLink(token)).guests as Rec[]).map((guest) => guest.id);
    expect(ids).toEqual([dan, ioana]);
    expect((await openLink(token)).plus_one).toBeNull();
  });

  it("leave the link when it is unpaired by hand", async () => {
    const { dan, ioana, token } = await setUp();
    const result = await answerLink(token, { status: "yes", coming: [ioana], plus_one: plusOne("Mihai Radu") });
    const mihai = (result.body.plus_one as Rec).id;
    expect((await call("guestPartner", "DELETE", { params: { id: String(ioana) } })).status).toBe(200);
    expect(await getGuest(ioana)).toMatchObject({ partner_id: null, rsvp_group_id: null });
    expect(await getGuest(mihai)).toMatchObject({ added_by_rsvp: false });
    expect(((await openLink(token)).guests as Rec[]).map((guest) => guest.id)).toEqual([dan]);
  });

  it("are not left pointing at a deleted link holder", async () => {
    const { dan, ioana, token } = await setUp();
    await answerLink(token, { status: "yes", coming: [dan] });
    expect((await call("guest", "DELETE", { params: { id: String(dan) } })).status).toBe(200);
    expect(await getGuest(ioana)).toMatchObject({ rsvp_group_id: null });
    expect((await openLink(token)).guests).toBeUndefined();
  });

  it("count as having an RSVP link in the guest list filter", async () => {
    const { rsvpLinkState } = await import("@/features/guests/model/rsvp-link-state");
    const separated = aGuest({ id: 2, rsvp_group_id: 1 });
    const theirPlusOne = aGuest({ id: 3 });
    const records = [{ ...separated, partner_id: 3 }, theirPlusOne];
    expect(rsvpLinkState(separated, [separated])).toBe("sent");
    expect(rsvpLinkState(theirPlusOne, records)).toBe("sent");
  });

  it("show the new notes in the history in Romanian", async () => {
    const { setCurrentLang, DEFAULT_LANG } = await import("@/shared/i18n");
    const { translateSummary } = await import("@/features/history/model/history-text");
    setCurrentLang("ro");
    try {
      expect(
        translateSummary(
          "Ioana Ion replied through their RSVP link: will attend; Dan Ion can't attend; brings plus-one Mihai Radu",
        ),
      ).toBe("Ioana Ion a răspuns prin link: vine; Dan Ion nu poate veni; vine cu însoțitorul Mihai Radu");
      expect(
        translateSummary("Dan Ion replied through their RSVP link: will attend; Dan Ion and Ioana Ion come together"),
      ).toBe("Dan Ion a răspuns prin link: vine; Dan Ion și Ioana Ion vin împreună");
    } finally {
      setCurrentLang(DEFAULT_LANG);
    }
  });
});
