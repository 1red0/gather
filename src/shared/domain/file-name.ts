/** How a downloaded file is called: what it is, whose wedding and its day, so that nobody mixes up two of them. */
import type { Lang } from "@/shared/i18n";

import { dateParts } from "./dates";

/** Longer than this, a name is cut: phones show only the start of it. */
const LONGEST_NAME = 60;

const LOCALES: Record<Lang, string> = { ro: "ro-RO", en: "en-GB" };

/** Small letters and figures with "-" between words: "Nunta Ilinca & Matei" is "nunta-ilinca-matei". */
const joined = (text: string): string =>
  text
    .normalize("NFD")
    .replace(/\p{Mn}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "");

/** "12-iunie-2027" */
function dayIn(lang: Lang, iso: string): string {
  const [year, month, day] = dateParts(iso);
  const format = { day: "numeric", month: "long", year: "numeric" } as const;
  return joined(new Date(year, month - 1, day).toLocaleDateString(LOCALES[lang], format));
}

/** "lista-invitati-ilinca-matei-28-mai-2027.pdf"; without what isn't known. */
export function downloadName(
  what: string,
  { lang, wedding, date }: { lang: Lang; wedding?: string | null | undefined; date?: string | null | undefined },
  ending: "pdf" | "csv" | "zip",
): string {
  const whose = joined(wedding ?? "")
    .slice(0, LONGEST_NAME)
    .replace(/-$/, "");
  return `${[what, whose, date && dayIn(lang, date)].filter(Boolean).join("-")}.${ending}`;
}
