import { t } from "@/shared/i18n";

import { refusalText } from "./error-text";

/** What the browser knows about a field: its rules, and which of them its value breaks. */
export interface CheckedField {
  type: string;
  /** What a field that checks itself says is wrong, such as an amount. */
  validationMessage?: string;
  validity: Partial<ValidityState>;
  dataset: Partial<Record<string, string>>;
  min?: string;
  max?: string;
  step?: string;
}

/** Under a list of choices "fill this in" makes no sense. */
const isChoice = ({ type }: CheckedField) => type === "radio" || type === "select-one";

/** What is wrong with a number or a day outside its limits. */
function limitProblem({ validity, type, min = "", max = "", step }: CheckedField): string | null {
  if (validity.rangeOverflow)
    // Days that have a limit are of what was paid already.
    return type === "date"
      ? t("The day can't be in the future.")
      : refusalText({ code: "numberTooBig", values: { most: max } });
  if (validity.rangeUnderflow) return refusalText({ code: "numberTooSmall", values: { least: min } });
  if (validity.stepMismatch) return step === "1" ? t("Write a whole number.") : t("Write at most two decimals.");
  return null;
}

/** What to do about the rule a field breaks; null when it breaks none. */
export function ruleProblem(field: CheckedField): string | null {
  const { validity, dataset, type, validationMessage = "" } = field;
  if (validity.badInput) return type === "date" ? t("Write the whole date.") : t("Write a number.");
  if (validity.valueMissing) return isChoice(field) ? t("Choose one.") : t("Fill this in.");
  if (validity.customError) return validationMessage;
  if (validity.typeMismatch) return refusalText({ code: "emailNotValid" });
  if (validity.patternMismatch) return dataset.problem ?? null;
  return limitProblem(field);
}
