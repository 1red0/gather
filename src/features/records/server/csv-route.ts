import { currentEventId } from "@/server/actor";
import { getDb } from "@/server/db";
import { parseEnum, respondWith } from "@/server/http";
import { downloadName } from "@/shared/domain/file-name";
import { type Lang, LANGS } from "@/shared/i18n";

import { csvResponse } from "./csv";

type Db = Awaited<ReturnType<typeof getDb>>;

/** What the file is, whose wedding and its day (src/shared/domain/file-name.ts). */
async function nameOf(db: Db, what: string, lang: Lang): Promise<string> {
  const [wedding, details] = await Promise.all([
    db.selectFrom("events").select("name").where("id", "=", currentEventId()).executeTakeFirst(),
    db.selectFrom("event_details").select("event_date").executeTakeFirst(),
  ]);
  return downloadName(what, { lang, wedding: wedding?.name, date: details?.event_date }, "csv");
}

/** The handler of a CSV download: in the language asked for with `?lang=`, English unless it says otherwise. */
export function csvRoute(
  what: Record<Lang, string>,
  write: (db: Db, lang: Lang, query: URLSearchParams) => Promise<string>,
) {
  return (request: Request) =>
    respondWith(async () => {
      const { searchParams } = new URL(request.url);
      const lang = parseEnum(searchParams.get("lang") ?? "en", LANGS, "lang");
      const db = await getDb();
      return csvResponse(await nameOf(db, what[lang], lang), await write(db, lang, searchParams));
    });
}
