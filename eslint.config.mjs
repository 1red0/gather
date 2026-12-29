import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import jsxA11y from "eslint-plugin-jsx-a11y";
import { defineConfig, globalIgnores } from "eslint/config";
import tseslint from "typescript-eslint";

import { SIZE_RULES } from "./quality.config.mjs";

/** Everything is an error: a rule worth having is one that stops the merge. */
const TESTS = ["tests/**", "e2e/**"];

/** What a file may not contain, so that the whole app is written one way: with functions. */
const FUNCTIONAL = [
  {
    // The two that a library asks for: an error to throw, and Kysely's plugin.
    selector: "ClassDeclaration:not([id.name=/^(HttpError|EventScoper)$/]), ClassExpression",
    message: "Write functions, not classes (docs/guides/code-style.md).",
  },
  { selector: "TSEnumDeclaration", message: "Use a list `as const` (src/shared/domain/enums.ts) instead of an enum." },
];

/** How a screen loads and what it says when something fails (docs/guides/screens.md). */
const SCREENS = [
  {
    selector: "TSAsExpression[typeAnnotation.typeName.name='Error']",
    message:
      "Say why it failed with errorText(), or tell refusals apart with failedWith() (src/shared/client/error-text.ts).",
  },
  {
    selector: "CallExpression[callee.name=/^use(Layout)?Effect$/] CallExpression[callee.name=/^(api|listAll|fetch)$/]",
    message: "Load with useLoaded() (src/shared/hooks/useLoaded.ts), not in an effect.",
  },
  {
    selector:
      "CallExpression[callee.object.object.name='window'][callee.object.property.name='location'][callee.property.name='assign']",
    message: "Go to another page with leaveFor() (src/shared/client/leave.ts).",
  },
];

/**
 * Who may import whom: src/app (the addresses) uses features, features use
 * src/shared and, in their own server folder, src/server. Nothing goes back up.
 */
const TO_SERVER = {
  group: ["@/server/**", "@/features/*/server/**", "../server/**"],
  message: "This runs in the browser: call the API (src/shared/client/api.ts) instead of the server's code.",
  allowTypeImports: true,
};
const TO_FEATURES = {
  group: ["@/features/**"],
  message: "Features are built from src/shared and src/server, which can't use one.",
  allowTypeImports: true,
};
const TO_ADDRESSES = { group: ["@/app/**"], message: "src/app holds the addresses: it uses the features." };
const TO_SCREENS = {
  // These patterns know no {a,b}.
  group: ["ui", "hooks"].flatMap((folder) => [`@/features/*/${folder}/**`, `../${folder}/**`, `@/shared/${folder}/**`]),
  message: "Rules and the server know nothing of screens.",
};
const mayNotImport = (...patterns) => ({
  "@typescript-eslint/no-restricted-imports": ["error", { patterns }],
});

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ["**/*.{ts,tsx,mts}"],
    extends: [tseslint.configs.strictTypeChecked, tseslint.configs.stylisticTypeChecked],
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
    linterOptions: { reportUnusedDisableDirectives: "error" },
    rules: {
      ...jsxA11y.flatConfigs.strict.rules,
      "no-nested-ternary": "error",
      // ---- One way of writing: functions, values that don't change, no surprises.
      "no-restricted-syntax": ["error", ...FUNCTIONAL],
      "no-param-reassign": ["error", { props: false }],
      "no-var": "error",
      "prefer-const": "error",
      eqeqeq: ["error", "always", { null: "ignore" }],
      "no-console": "error",
      "no-else-return": "error",
      "@typescript-eslint/consistent-type-imports": ["error", { fixStyle: "inline-type-imports" }],
      "@typescript-eslint/array-type": ["error", { default: "array-simple" }],
      // React takes async functions as event handlers.
      "@typescript-eslint/no-misused-promises": ["error", { checksVoidReturn: { attributes: false } }],
      "@typescript-eslint/switch-exhaustiveness-check": "error",
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", ignoreRestSiblings: true }],
      // "" often means "nothing given" here, and falls back like null does.
      "@typescript-eslint/prefer-nullish-coalescing": ["error", { ignorePrimitives: { string: true } }],
      // Numbers read the same in a text however they are written.
      "@typescript-eslint/restrict-template-expressions": ["error", { allowNumber: true }],
      // `return refuse("…")` stops a form early, in one line.
      "@typescript-eslint/no-confusing-void-expression": "off",
      // ---- Imports: features don't go round in circles.
      "import/no-cycle": "error",
      "import/no-self-import": "error",
      "import/no-duplicates": "error",
      "import/first": "error",
    },
  },
  {
    // Everything but the server's code runs in the browser too.
    files: ["src/shared/**", "src/features/*/{ui,hooks,model,pdf}/**"],
    ignores: ["src/shared/client/leave.ts"],
    rules: { "no-restricted-syntax": ["error", ...FUNCTIONAL, ...SCREENS] },
  },
  { files: ["src/features/*/{ui,hooks}/**"], rules: mayNotImport(TO_SERVER, TO_ADDRESSES) },
  { files: ["src/features/*/{model,pdf}/**"], rules: mayNotImport(TO_SERVER, TO_ADDRESSES, TO_SCREENS) },
  { files: ["src/features/*/server/**"], rules: mayNotImport(TO_ADDRESSES, TO_SCREENS) },
  { files: ["src/shared/**"], rules: mayNotImport(TO_SERVER, TO_ADDRESSES, TO_FEATURES) },
  { files: ["src/server/**"], rules: mayNotImport(TO_ADDRESSES, TO_SCREENS, TO_FEATURES) },
  ...SIZE_RULES,
  {
    files: TESTS,
    rules: {
      // Tests read the API's answers as they come: a field that isn't there fails the test itself.
      "@typescript-eslint/no-unsafe-argument": "off",
      "@typescript-eslint/no-unsafe-assignment": "off",
      "@typescript-eslint/no-unsafe-call": "off",
      "@typescript-eslint/no-unsafe-member-access": "off",
      "@typescript-eslint/no-unsafe-return": "off",
      "@typescript-eslint/no-non-null-assertion": "off",
      // Stand-ins for functions that wait, or do something.
      "@typescript-eslint/require-await": "off",
      "@typescript-eslint/no-empty-function": "off",
    },
  },
  {
    // Commands talk to whoever runs them, and the monitoring writes the server's log.
    files: [
      "scripts/**",
      ".github/zap/**",
      "e2e/prepare-db.ts",
      "src/server/monitoring.ts",
      "src/shared/monitoring/**",
    ],
    rules: { "no-console": "off" },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Test reports.
    "test-results/**",
    "e2e-results/**",
  ]),
]);

export default eslintConfig;
