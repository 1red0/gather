import { t } from "@/shared/i18n";

import { refusalText } from "./error-text";

/*
 * Which fields of a form are wrong, and why, in the app's own words: red, with
 * a sentence under the field that is tied to it for screen readers. The rules
 * are the fields' own (`required`, `max`, `pattern`), so there is one of each.
 * `data-problem` says what a `pattern` asks for, and `data-repeats` names the
 * field that a second typing of the same must match.
 */

type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

const FIELDS = "input, select, textarea";
const MESSAGE = "field-problem";

const differsFromFirst = ({ dataset, form, value }: Field) => {
  const first = dataset.repeats && form?.elements.namedItem(dataset.repeats);
  return first instanceof HTMLInputElement && first.value !== value;
};
const isWrong = (field: Field) => field.willValidate && (!field.validity.valid || differsFromFirst(field));

/** Under a list of choices "fill this in" makes no sense. */
const isChoice = ({ type }: Field) => type === "radio" || type === "select-one";

/** What is wrong with a number or a day outside its limits. */
function limitProblem(field: Field): string | null {
  if (!(field instanceof HTMLInputElement)) return null;
  const { validity, type, min, max, step } = field;
  if (validity.rangeOverflow)
    // Days that have a limit are of what was paid already.
    return type === "date"
      ? t("The day can't be in the future.")
      : refusalText({ code: "numberTooBig", values: { most: max } });
  if (validity.rangeUnderflow) return refusalText({ code: "numberTooSmall", values: { least: min } });
  if (validity.stepMismatch) return step === "1" ? t("Write a whole number.") : t("Write at most two decimals.");
  return null;
}

/** What to do about a field that is wrong; null when it looks right from here. */
function problemOf(field: Field): string | null {
  const { validity, dataset } = field;
  if (validity.badInput) return field.type === "date" ? t("Write the whole date.") : t("Write a number.");
  if (validity.valueMissing) return isChoice(field) ? t("Choose one.") : t("Fill this in.");
  if (validity.typeMismatch) return refusalText({ code: "emailNotValid" });
  if (validity.patternMismatch) return dataset.problem ?? null;
  if (differsFromFirst(field)) return t("The two passwords are not the same.");
  return limitProblem(field);
}

/** Says under a field, or a group such as a list of payments, what its first wrong one needs. */
function explain(place: Element) {
  const before = place.querySelector(`.${MESSAGE}`);
  if (before) place.querySelector(`[aria-describedby="${before.id}"]`)?.removeAttribute("aria-describedby");
  before?.remove();
  const field = place.querySelector<Field>(`:is(${FIELDS})[aria-invalid]`);
  place.classList.toggle("is-invalid", field !== null);
  const problem = field && problemOf(field);
  if (!problem) return;
  const message = document.createElement("small");
  message.className = MESSAGE;
  message.id = `problem-${crypto.randomUUID()}`;
  message.textContent = problem;
  place.append(message);
  field.setAttribute("aria-describedby", message.id);
}

function setMark(field: Element, wrong: boolean) {
  if (wrong) field.setAttribute("aria-invalid", "true");
  else field.removeAttribute("aria-invalid");
  const place = field.closest(".form-field");
  if (place) explain(place);
}

/** Marks a field that only the server could tell is wrong. */
export const markField = (field: Element) => setMark(field, true);

/** Takes the mark off a field that is being changed. */
export const unmarkField = (field: Element) => field.hasAttribute("aria-invalid") && setMark(field, false);

const marked = (form: Element) => [...form.querySelectorAll<Field>(`:is(${FIELDS})[aria-invalid]`)];

/** Takes the marks off fields that another field's change has made right; true when none is left. */
export function unmarkRight(form: Element): boolean {
  for (const field of marked(form)) if (!isWrong(field)) setMark(field, false);
  return marked(form).length === 0;
}

/** Marks every field of a form that is wrong and goes to the first; true when there is any. */
export function markWrongFields(form: HTMLFormElement): boolean {
  for (const field of marked(form)) setMark(field, false);
  const wrong = [...form.querySelectorAll<Field>(FIELDS)].filter(isWrong);
  for (const field of wrong) setMark(field, true);
  wrong[0]?.focus({ preventScroll: true });
  wrong[0]?.scrollIntoView({ block: "center", behavior: "smooth" });
  return wrong.length > 0;
}
