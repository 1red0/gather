/** What is chosen for the weddings of an account before it is deleted. */
import { describe, expect, it } from "vitest";

import { settle, usualChoice } from "@/features/accounts/model/settled-weddings";
import type { OtherMember } from "@/shared/domain/own-account";

const member = (id: number, more: Partial<OtherMember> = {}): OtherMember => ({
  id,
  username: `m${id}`,
  role: "viewer",
  can_take: true,
  ...more,
});
const wedding = (...members: OtherMember[]) => ({ id: 1, name: "Nunta", members });

describe("the weddings of an account that is deleted", () => {
  it("go to another admin at first, are deleted with nobody to leave them to, and otherwise wait for a choice", () => {
    expect(usualChoice(wedding(member(2), member(3, { role: "admin" })))).toEqual({ to: 3 });
    expect(usualChoice(wedding(member(2)))).toBeNull();
    expect(usualChoice(wedding(member(2, { can_take: false })))).toEqual({ typed: "" });
    expect(usualChoice(wedding())).toEqual({ typed: "" });
  });

  it("are all settled, with the name typed right for one that others lose", () => {
    const shared = wedding(member(2));
    expect(settle([{ wedding: shared, choice: null }])).toBeNull();
    expect(settle([{ wedding: shared, choice: { typed: "nunta" } }])).toBeNull();
    expect(settle([{ wedding: shared, choice: { typed: "Nunta " } }])).toEqual({
      leave_weddings: [],
      delete_weddings: [{ id: 1, name: "Nunta" }],
    });
    expect(
      settle([
        { wedding: shared, choice: { to: 2 } },
        { wedding: { ...wedding(), id: 5 }, choice: { typed: "" } },
      ]),
    ).toEqual({ leave_weddings: [{ id: 1, user_id: 2 }], delete_weddings: [{ id: 5 }] });
  });
});
