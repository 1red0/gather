/**
 * Which letters the small PDF fonts have (public/fonts/DejaVuSans*-common.ttf): Latin, Greek and
 * Cyrillic, punctuation, and the signs the app writes. They are a tenth of the whole fonts, and
 * without the tables for kerning and ligatures, which pdf-lib reads slowly and doesn't print.
 *
 * Made from DejaVuSans.ttf and DejaVuSans-Bold.ttf with fonttools, the same ranges as below:
 * pyftsubset DejaVuSans.ttf --layout-features='' --no-hinting
 *   --drop-tables+=FFTM,GSUB,GPOS,GDEF,kern --output-file=DejaVuSans-common.ttf
 *   --unicodes=U+0000-024F,U+02B0-036F,U+0370-03FF,U+0400-04FF,U+1E00-1EFF,U+2010-2027,U+202F-2044,…
 */
const COMMON = new RegExp(
  `^[${[
    String.raw`\u0000-\u024F\u02B0-\u036F\u0370-\u03FF\u0400-\u04FF\u1E00-\u1EFF`,
    String.raw`\u2010-\u2027\u202F-\u2044\u20AC\u2116\u2122\u2190-\u2199\u2212\u2248\u2260-\u2265`,
    String.raw`\u2605-\u2606\u2665\u2713-\u2717`,
  ].join("")}]*$`,
  "u",
);

/** Whether the small fonts can print this text; other alphabets need the whole ones. */
export const hasCommonLetters = (text: string): boolean => COMMON.test(text);

/** The alphabets the whole DejaVu fonts have. */
const ALPHABETS = ["Latin", "Greek", "Cyrillic", "Armenian", "Hebrew", "Arabic", "Georgian", "Lao"];
const WITHOUT_FONT = new RegExp(
  `(?![${ALPHABETS.map((name) => `\\p{scx=${name}}`).join("")}\\p{scx=Common}])\\p{L}+`,
  "gu",
);

/** The first words in letters no font here has, such as "李小龙": they print as empty boxes. */
export const lettersWithoutFont = (text: string): string[] => [...new Set(text.match(WITHOUT_FONT))].slice(0, 3);
