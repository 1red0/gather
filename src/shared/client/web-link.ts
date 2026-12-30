/** A web address without its beginning, such as www.example.com/menu. */
const BARE = String.raw`[\p{L}\p{N}\-]+(\.[\p{L}\p{N}\-]+)+(:\d+)?([\/?#]\S*)?`;
const FULL = String.raw`[Hh][Tt][Tt][Pp][Ss]?:\/\/\S+`;

/** What a link's field takes: an address with or without https://, or a text that has one in it, as map apps copy it. */
export const WEB_LINK_PATTERN = String.raw`\s*${BARE}\s*|([^]*\s)?${FULL}(\s[^]*)?`;

const IS_BARE = new RegExp(`^${BARE}$`, "u");
const HAS_FULL = new RegExp(FULL, "u");

/** The address in what was typed or pasted; a text without one stays as it is. */
export function webLinkIn(text: string): string {
  const typed = text.trim();
  if (IS_BARE.test(typed)) return `https://${typed}`;
  return HAS_FULL.exec(typed)?.[0] ?? typed;
}
