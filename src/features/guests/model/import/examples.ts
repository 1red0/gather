/** Short examples of what a pasted list can say besides names and phones, each one read by read-list.ts. */
import { t } from "@/shared/i18n";

export interface ExampleGroup {
  /** Where on the list it goes. */
  where: string;
  /** What it is about, and how to write it. */
  examples: Array<[about: string, text: string]>;
}

export const besideName = (): ExampleGroup => ({
  where: t("Next to the name"),
  examples: [
    [t("Children"), t("Ana Pop + 2 children")],
    [t("Notes"), t("Ana Pop (by train)")],
  ],
});

export const aboveNames = (): ExampleGroup => ({
  where: t("On a line above, for everyone under it"),
  examples: [
    [t("Side"), t("Bride's side:")],
    [t("Guest type"), t("Friends:")],
  ],
});

/** What it is about is the column's heading too. */
export const inColumns = (): ExampleGroup => ({
  where: t("In Excel, a column with this heading"),
  examples: [
    [t("Plus-one"), "Dan Pop"],
    [t("Menu"), t("vegetarian")],
    [t("RSVP"), t("coming")],
    [t("Allergies or diet"), t("gluten-free")],
  ],
});
