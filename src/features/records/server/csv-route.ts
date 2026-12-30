import { getDb } from "@/server/db";
import { parseEnum, respondWith } from "@/server/http";
import { type Lang, LANGS } from "@/shared/i18n";

import { csvResponse } from "./csv";

type Db = Awaited<ReturnType<typeof getDb>>;

/** The handler of a CSV download: in the language asked for with `?lang=`, English unless it says otherwise. */
export function csvRoute(
  names: Record<Lang, string>,
  write: (db: Db, lang: Lang, query: URLSearchParams) => Promise<string>,
) {
  return (request: Request) =>
    respondWith(async () => {
      const { searchParams } = new URL(request.url);
      const lang = parseEnum(searchParams.get("lang") ?? "en", LANGS, "lang");
      return csvResponse(names[lang], await write(await getDb(), lang, searchParams));
    });
}
