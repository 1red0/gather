import { DEFAULT_LANG, isLang, type Lang } from ".";

/** What a guest's phone tells about them, before they pick a language themselves. */
export interface Visitor {
  /** `lang` in the link's address: the couple chose it when they sent the link. */
  asked: string | null;
  languages: readonly string[];
  timeZone: string;
}

const AT_HOME = new Set(["Europe/Bucharest", "Europe/Chisinau"]);

/**
 * The language a guest's page opens in. Many phones in Romania are set to
 * English, so a foreign language counts only on a phone that is abroad.
 */
export function guestLang({ asked, languages, timeZone }: Visitor): Lang {
  if (isLang(asked)) return asked;
  const speaksRomanian = languages.some((language) => /^(ro|mo)\b/i.test(language));
  return speaksRomanian || languages.length === 0 || AT_HOME.has(timeZone) ? DEFAULT_LANG : "en";
}
