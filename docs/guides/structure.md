# Where things go

Read this before adding, moving or splitting a file.

What each folder and feature holds, and a change followed through them, is in the README's [Project structure](../../README.md#project-structure): read it first when you don't know the code. When you add, rename or remove a feature or a folder it names, correct it there in the same PR.

- One folder per feature, `src/features/<name>/`: `ui` (components), `hooks`, `model` (rules and calculations, no React), `pdf`, and `server` (business rules on the server). Leave out the folders a feature doesn't need, and add no other kind.
- Imports go one way: `src/app` (addresses only) → `src/features` → `src/shared` and, from a feature's `server` folder, `src/server`. `src/shared` runs in the browser and knows no feature. `model` and `pdf` know no screens. A feature may use another's `model`, `ui` or `server`, never in a circle. Import files of the same feature by relative path, the rest through `@/`. ESLint checks all of it (`eslint.config.mjs`).
- `src/app/api/v1/**/route.ts` are thin: parse params/body, call a service, wrap with `respond()` from `src/server/http.ts`. Keep URL paths stable; they are the public API contract (shared with the old FastAPI version).
- Guests and tables have dedicated services; plain CRUD resources are configured in `src/features/records/server/resources.ts`.
- Validation lives in `src/shared/domain/schemas/` (zod, `strictObject` so unknown fields are rejected). Enums and fixed rules live in `src/shared/domain/enums.ts`.
- The UI is client components in each feature's `ui` folder, fed by the API; the pieces they share are in `src/shared/ui`. Resource screens are driven by the config in `src/features/records/model/resources/`, one file per list (read it through `resource(key)` / `choices(name)`, which translate it).
- Styles are plain CSS, listed in order in `src/app/globals.css`: tokens, then what several screens share (`src/shared/styles/`, one file for each thing), then each feature's own beside its components (`src/features/<name>/ui/`), then what wins over them (`motion.css`, `overrides.css`). A style sheet has at most 300 lines. Of two rules that weigh the same the later file wins, so add a file to the group it belongs to, and never repeat a rule to win.
- A PDF is drawn by functions that take the document being written first (`Pdf`, `src/shared/pdf/pdf.ts`): blocks from `src/shared/pdf/blocks.ts` and `draw.ts`, and what only one PDF has in its feature's `pdf` folder.

## Which folder

| What it is | Where it goes |
| --- | --- |
| An address: a page or an API route | `src/app`, a few lines that call a feature |
| A component of one feature | `src/features/<name>/ui` |
| State, loading and saving for a screen | `src/features/<name>/hooks` |
| A rule or a calculation, without React | `src/features/<name>/model` |
| What only the server does | `src/features/<name>/server` |
| What several features use, in the browser | `src/shared` (`ui`, `hooks`, `client`, `domain`) |
| What several features use, on the server | `src/server` |

Something goes into `src/shared` when a second feature needs it, not before.

## Recipes

**A field of a list** (such as a supplier's website):

1. A migration in `src/server/db/migrations/` and the column in `src/server/db/tables/`. See [database.md](database.md).
2. Its rules in `src/shared/domain/schemas/`, and its type in `src/shared/domain/records.ts` when it isn't taken from the schema.
3. How the list shows and edits it, in `src/features/records/model/resources/<list>.ts`.
4. Its Romanian texts, in `src/shared/i18n/ro/`. See [translations.md](translations.md).
5. The demo's rows in `src/features/demo/model/`, and the API's description (`pnpm api:definition`).
6. A test of its rule. If it says something about a person, the [privacy notice](privacy.md).

**A page of the planner:** the screen in a feature's `ui`, its address in `src/app/(planner)/<name>/page.tsx` and in `src/app/demo/<name>/page.tsx`, its place in the menu in `src/features/planner/model/navigation.ts`. What it needs that the design system doesn't have goes there too ([screens.md](screens.md)).

**An API route:** see [api.md](api.md).
