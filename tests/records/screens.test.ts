/** The settings of the list screens. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { choiceLabel, choices } from "@/features/records/model/choices";
import { findPartner, isCouple, isSpecialGuest, partnerLabel } from "@/features/guests/model/pairs";
import { resource, resourceKeys } from "@/features/records/model/resources";
import { setCurrentLang } from "@/shared/i18n";
import { itemAt } from "@/shared/item-at";
import { aGuest } from "../support/records";

afterEach(() => {
  setCurrentLang("ro");
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("resource screens", () => {
  it("are configured in both languages", () => {
    for (const lang of ["ro", "en"] as const) {
      setCurrentLang(lang);
      for (const key of resourceKeys) {
        const config = resource(key);
        expect(config.title, key).toBeTruthy();
        expect(config.fields.length, key).toBeGreaterThan(0);
        for (const field of config.fields) expect(field.label, `${key}.${field.name}`).toBeTruthy();
      }
    }
    setCurrentLang("en");
  });

  it("label fixed lists", () => {
    setCurrentLang("ro");
    expect(choices("menu_type")).toEqual([
      ["standard", "Standard"],
      ["vegetarian", "Vegetarian"],
    ]);
    expect(choiceLabel("guest_side", "groom")).toBe("Partea mirelui");
    expect(choiceLabel("guest_side", "nowhere")).toBe("nowhere");
    expect(choiceLabel("guest_side", null)).toBe("");
  });

  it("find and describe a guest's partner", () => {
    setCurrentLang("en");
    const guests = [
      aGuest({ id: 1, name: "Ana", guest_type: "friend", partner_id: 2 }),
      aGuest({ id: 2, name: "Mihai", guest_type: "friend", partner_id: null }),
      aGuest({ id: 3, name: "Maria", guest_type: "bride", partner_id: 4 }),
      aGuest({ id: 4, name: "Ion", guest_type: "groom", partner_id: null }),
      aGuest({ id: 5, name: "Dan", guest_type: "family", partner_id: null }),
    ];
    expect(findPartner(itemAt(guests, 0), guests)?.name).toBe("Mihai");
    expect(findPartner(itemAt(guests, 1), guests)?.name).toBe("Ana");
    expect(partnerLabel(itemAt(guests, 0), guests)).toBe("Comes with Mihai");
    expect(partnerLabel(itemAt(guests, 1), guests)).toBe("Comes with Ana");
    expect(partnerLabel(itemAt(guests, 2), guests)).toBe("Partner of Ion");
    expect(partnerLabel(itemAt(guests, 4), guests)).toBeNull();
    expect(isCouple("bride")).toBe(true);
    expect(isCouple("godparent")).toBe(false);
    expect(isSpecialGuest("godparent")).toBe(true);
    expect(isSpecialGuest("friend")).toBe(false);
  });
});
