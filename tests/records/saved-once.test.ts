/** A form sent again after its answer got lost adds its record once. */
import { beforeEach, describe, expect, it } from "vitest";

import { SAVE_HEADER } from "@/shared/domain/weddings";

import { signIn } from "../support/accounts";
import { call, ok, refusedWith } from "../support/api";

beforeEach(signIn);

const sentBy = (saveId: string, body: object) => ({ body, headers: { [SAVE_HEADER]: saveId } });
const FORM = "one-open-form-0001";
const godparent = { name: "Nas Test", guest_type: "godparent", guest_side: "bride", menu_type: "standard" };

describe("a save that is repeated", () => {
  it("answers with the band it added the first time, whose cost and deposit count once", async () => {
    const band = {
      type: "music",
      description: "Trupa",
      price: 4000,
      payments: [{ amount: 700, currency: "RON", paid_on: "2026-01-10" }],
    };
    const first = await ok("entertainments", "POST", sentBy(FORM, band));
    expect(await call("entertainments", "POST", sentBy(FORM, band))).toEqual({
      status: 409,
      body: refusedWith("savedBefore", { id: first.id }),
    });
    expect(await ok("entertainments", "GET")).toHaveLength(1);
    // Another form may add one that is just the same.
    await ok("entertainments", "POST", sentBy("another-form-0002", band));
    expect(await ok("entertainments", "GET")).toHaveLength(2);
  });

  it("finds the guest, not the table that was made for them", async () => {
    const guest = await ok("guests", "POST", sentBy(FORM, godparent));
    expect((await call("guests", "POST", sentBy(FORM, godparent))).body).toEqual(
      refusedWith("savedBefore", { id: guest.id }),
    );
  });

  it("adds what was refused the first time", async () => {
    expect((await call("guests", "POST", sentBy(FORM, { ...godparent, phone: "abc" }))).status).toBe(422);
    await ok("guests", "POST", sentBy(FORM, godparent));
  });

  it("refuses an id that others could guess", async () => {
    expect((await call("guests", "POST", sentBy("1", godparent))).status).toBe(422);
  });
});
