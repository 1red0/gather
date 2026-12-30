/** Adding many guests one after another: what the form keeps, and the slips it points out. */
import { afterEach, describe, expect, it } from "vitest";

import { namesakes } from "@/features/guests/model/namesakes";
import { dialledDigits, looksTooShort } from "@/features/guests/model/phone-numbers";
import { rulesOf } from "@/features/records/model/editor/form-rules";
import { initialState, nextState, type FormState, type Subject } from "@/features/records/model/editor/form-state";
import { addedNames } from "@/features/records/model/editor/pairing";
import { resource } from "@/features/records/model/resources";
import { pageWith } from "@/shared/client/pages";
import type { ApiRecord } from "@/shared/client/api";
import { setCurrentLang } from "@/shared/i18n";
import { signIn } from "../support/accounts";
import { at, ok } from "../support/api";
import { aGuest } from "../support/records";

afterEach(() => setCurrentLang("ro"));

const about = (record: ApiRecord | null = null): Subject => ({
  config: resource("guests"),
  record,
  records: [],
  tables: [],
});
const filled = (values: FormState["values"], some: Partial<FormState> = {}): FormState => {
  const start = initialState(about());
  return { ...start, ...some, values: { ...start.values, ...values } };
};

describe("the form for a new guest", () => {
  it("starts with the standard menu, for the plus-one too", () => {
    expect(initialState(about())).toMatchObject({
      values: { menu_type: "standard" },
      plusOne: { menu_type: "standard" },
    });
  });

  it("goes on with the type, side, menu and ceremonies of the guest before, and nothing else", () => {
    const before = filled(
      { name: "Paula Neagu", guest_type: "family", guest_side: "groom", menu_type: "vegetarian", attends_church: true },
      { childMenus: ["child"], plusOne: { name: "Dan Neagu", menu_type: "standard", phone: "" } },
    );
    before.values.phone = "0722334455";
    before.values.plus_one = true;
    const next = nextState(about(), before);
    expect(next.values).toMatchObject({
      name: "",
      phone: "",
      plus_one: false,
      guest_type: "family",
      guest_side: "groom",
      menu_type: "vegetarian",
      attends_church: true,
    });
    expect(next).toMatchObject({ childMenus: [], plusOne: { name: "" } });
  });

  it("starts afresh after the bride and groom", () => {
    expect(nextState(about(), filled({ guest_type: "bride", guest_side: "none" })).values).toMatchObject({
      guest_type: "",
      guest_side: "",
    });
  });

  it("points out a mobile number with missing digits", () => {
    const hint = (phone: string) =>
      rulesOf(about(), filled({ phone }), { currency: "RON", format: String }).hints.phone;
    expect(hint("07223344")).toContain("10 cifre");
    expect(hint("+40 722 334 45")).toContain("10 cifre");
    expect(hint("0722 334 455")).toBeUndefined();
    expect(hint("+33 6 12 34 56 78")).toBeUndefined();
    // Still being typed.
    expect(hint("0722")).toBeUndefined();
  });
});

describe("guests with the same name", () => {
  const list = [{ name: "Paula Neagu" }, { name: "Ștefan Popescu" }];

  it("are found however the name is typed", () => {
    expect(namesakes(["paula  neagu", "STEFAN POPESCU", "Ana Pop"], list)).toEqual(["Paula Neagu", "Ștefan Popescu"]);
    expect(namesakes(["Paula", ""], list)).toEqual([]);
  });

  it("are looked for among everyone the form adds", () => {
    const plusOne = { name: "Dan Neagu", menu_type: "standard", phone: "" };
    expect(addedNames(about(), filled({ name: "Paula" }, { plusOne }))).toEqual(["Paula"]);
    expect(addedNames(about(), filled({ name: "Paula", plus_one: true }, { plusOne }))).toEqual(["Paula", "Dan Neagu"]);
    const guest = { ...aGuest({ id: 1, name: "Paula" }) };
    const changed = { ...initialState(about(guest)), partnerMode: "new" as const, newPartner: plusOne };
    expect(addedNames(about(guest), changed)).toEqual(["Dan Neagu"]);
    expect(addedNames(about(guest), { ...changed, partnerMode: "existing" })).toEqual([]);
  });
});

it("reads a mobile number the same with and without the country's code", () => {
  for (const phone of ["0722334455", "+40 (722) 334-455", "0040722.33.44.55"])
    expect(dialledDigits(phone)).toBe("0722334455");
  expect(dialledDigits("+40 21 334 4550")).toBe("40213344550");
  expect(looksTooShort("0722334455")).toBe(false);
});

it("finds the page a record is on", () => {
  const list = Array.from({ length: 51 }, (_, index) => ({ id: index + 100 }));
  expect([100, 124, 125, 150].map((id) => pageWith(list, id, 25))).toEqual([1, 1, 2, 3]);
});

it("saves names with one space between the words", async () => {
  await signIn();
  const added = await ok("guests", "POST", {
    body: {
      name: "  ion   POPESCU ",
      guest_type: "friend",
      guest_side: "bride",
      menu_type: "standard",
      plus_one: true,
      partner: { name: "Ana \t Pop", menu_type: "standard" },
    },
  });
  expect(added).toMatchObject({ name: "ion POPESCU" });
  expect(await ok("guest", "GET", at(added.partner_id))).toMatchObject({ name: "Ana Pop" });
});
