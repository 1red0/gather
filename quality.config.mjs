/**
 * How big things may get. ESLint (eslint.config.mjs) refuses what is over; for what was over before
 * the rules came, `pnpm quality` (scripts/quality.ts) checks that it only ever gets smaller.
 */
/** @type {(max: number) => import("eslint").Linter.RuleEntry} */
const size = (max) => ["error", { max, skipBlankLines: true, skipComments: true }];

/** @type {import("eslint").Linter.Config[]} */
export const SIZE_RULES = [
  {
    files: ["**/*.{ts,tsx,mts}"],
    rules: {
      "max-lines": size(300),
      "max-lines-per-function": size(60),
      complexity: ["error", 10],
      "max-depth": ["error", 3],
      "max-params": ["error", 4],
      "max-nested-callbacks": ["error", 3],
    },
  },
  {
    // Components are mostly markup, so they may be longer than other functions.
    files: ["**/*.tsx"],
    rules: { "max-lines-per-function": size(150) },
  },
  {
    // A `describe` holds all the tests of a subject.
    files: ["tests/**", "e2e/**"],
    rules: { "max-lines-per-function": "off", "max-nested-callbacks": "off", "max-lines": size(500) },
  },
];

/** Lines a style sheet may have; ESLint doesn't read them. */
export const MAX_CSS_LINES = 300;
