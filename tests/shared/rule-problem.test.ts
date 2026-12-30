import { expect, it } from "vitest";

import { type CheckedField, ruleProblem } from "@/shared/client/rule-problem";
import { ro } from "@/shared/i18n/ro";

const broken = (type: string, rule: keyof ValidityState, more: Partial<CheckedField> = {}) =>
  ruleProblem({ type, validity: { [rule]: true }, dataset: {}, ...more });

it.each([
  ["text", "valueMissing", "Fill this in."],
  ["select-one", "valueMissing", "Choose one."],
  ["radio", "valueMissing", "Choose one."],
  ["number", "badInput", "Write a number."],
  ["date", "badInput", "Write the whole date."],
  ["date", "rangeOverflow", "The day can't be in the future."],
  ["number", "stepMismatch", "Write at most two decimals."],
] as const)("says what a %s field with %s needs", (type, rule, text) => {
  expect(broken(type, rule)).toBe(ro[text]);
});

it("names the limit of a number, and what a pattern asks for", () => {
  expect(broken("number", "rangeOverflow", { max: "15" })).toContain("15");
  expect(broken("number", "rangeUnderflow", { min: "2" })).toContain("2");
  expect(broken("number", "stepMismatch", { step: "1" })).toBe(ro["Write a whole number."]);
  expect(broken("tel", "patternMismatch", { dataset: { problem: "7-15 cifre" } })).toBe("7-15 cifre");
  expect(broken("text", "customError", { validationMessage: "Scrie suma" })).toBe("Scrie suma");
  expect(ruleProblem({ type: "text", validity: {}, dataset: {} })).toBeNull();
});
