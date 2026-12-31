/** The example file: a filled guest list that read-list.ts reads whole. Everyone in it is made up. */
import { saveFile } from "@/shared/client/download";
import { toCsv } from "@/shared/domain/csv";
import { downloadName } from "@/shared/domain/file-name";
import { currentLang, t } from "@/shared/i18n";

export function exampleCsv(): string {
  const [family, friends, vegetarian] = [t("Family"), t("Friends"), t("Vegetarian")];
  const [bride, groom, both] = [t("Bride's side"), t("Groom's side"), t("Both sides")];
  return toCsv(
    currentLang(),
    [
      t("Name"),
      t("Plus-one"),
      t("Phone"),
      t("Guest type"),
      t("Side"),
      t("Menu"),
      t("Children"),
      t("RSVP"),
      t("Allergies or diet"),
      t("Notes"),
    ],
    [
      ["Ana Exemplu", "Dan Exemplu", "0700 000 001", family, bride, t("Standard"), 2, t("coming"), null, null],
      ["Eva Model", null, "0700 000 002", friends, bride, vegetarian, 0, null, t("gluten-free"), null],
      ["Ion Model", "Mara Model", "0700 000 003", family, groom, t("Standard"), 1, null, null, t("by train")],
      ["Radu Probă", null, null, friends, both, t("Standard"), 0, t("Not coming"), null, null],
    ],
  );
}

export const downloadExample = () =>
  saveFile(
    new File([exampleCsv()], downloadName(t("example-guest-list"), { lang: currentLang() }, "csv"), {
      type: "text/csv;charset=utf-8",
    }),
  );
