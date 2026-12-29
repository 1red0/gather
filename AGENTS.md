<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

# Project guidelines

## Structure

- `src/app/api/v1/**/route.ts` are thin: parse params/body, call a service, wrap with `respond()` from `src/server/http.ts`. Keep URL paths stable; they are the public API contract (shared with the old FastAPI version).
- One folder per feature, `src/features/<name>/`: `ui` (components), `hooks`, `model` (rules and calculations, no React), `pdf`, and `server` (business rules on the server). Leave out the folders a feature doesn't need, and add no other kind.
- Imports go one way: `src/app` (addresses only) → `src/features` → `src/shared` and, from a feature's `server` folder, `src/server`. `src/shared` runs in the browser and knows no feature. `model` and `pdf` know no screens. A feature may use another's `model`, `ui` or `server`, never in a circle. Import files of the same feature by relative path, the rest through `@/`. ESLint checks all of it (`eslint.config.mjs`).
- Guests and tables have dedicated services; plain CRUD resources are configured in `src/features/records/server/resources.ts`.
- Validation lives in `src/shared/domain/schemas/` (zod, `strictObject` so unknown fields are rejected). Enums and fixed rules live in `src/shared/domain/enums.ts`.
- The API is described in `docs/openapi.json` (OpenAPI), which `pnpm api:definition` writes with `next-openapi-gen` from the comment above each handler in `src/app/api` (see "API comments" below). Never edit it by hand. The app doesn't serve it: opening it to the public is Andrei's decision.
- The UI is client components in each feature's `ui` folder, fed by the API; the pieces they share are in `src/shared/ui`. Resource screens are driven by the config in `src/features/records/model/resources/`, one file per list (read it through `resource(key)` / `choices(name)`, which translate it).
- Styles are plain CSS, listed in order in `src/app/globals.css`: tokens, then what several screens share (`src/shared/styles/`, one file for each thing), then each feature's own beside its components (`src/features/<name>/ui/`), then what wins over them (`motion.css`, `overrides.css`). A style sheet has at most 300 lines. Of two rules that weigh the same the later file wins, so add a file to the group it belongs to, and never repeat a rule to win.
- A PDF is drawn by functions that take the document being written first (`Pdf`, `src/shared/pdf/pdf.ts`): blocks from `src/shared/pdf/blocks.ts` and `draw.ts`, and what only one PDF has in its feature's `pdf` folder.
- Interface text is translated (`src/shared/i18n`): write it in English inside `t("…")` / `tn(n, one, many)` and add the Romanian text to `src/shared/i18n/ro/`, in the file of the feature that shows it (`common.ts` when several do); `tests/app/i18n.test.ts` fails on a missing one, and on one nothing shows any more. Romanian is the default. The API stays in English: a refusal carries a code, which the screens translate (see "Refusals"), and history summaries are shown through `translateSummary()` (add a pattern there for a new summary).
- Monitoring (`src/server/monitoring.ts`) sends requests, queries and errors to Grafana. On the server, log an unexpected error with `reportError()`, not `console.error()`. Never send names, emails, phone numbers, tokens, whole addresses or request bodies; a new fixed part of a URL goes into `src/shared/domain/route-pattern.ts` (`tests/server/monitoring.test.ts` checks it). What happens in browsers goes through `/api/monitoring` (`src/shared/monitoring/browser-reports.ts`); store nothing in the visitor's browser for it.

## Code style

The rules are in `eslint.config.mjs` and `quality.config.mjs`, all of them errors. CI fails on any of them.

- **Functions only.** No classes, except the two a library asks for (`EventScoper` for Kysely, `HttpError`). Pass what a function needs as arguments, and return a new value instead of changing the one you got.
- **Small pieces.** A file has at most 300 lines, a function 60, a component 150, with a complexity of at most 10. Split by what a piece does, and give it a name that says it.
- **Never worse.** No problem is left on a list of exceptions, so ESLint's `--suppress-all` and an `eslint-suppressions.json` are not a way out. `pnpm quality` compares the sizes, the exceptions and the style sheets with `main`, and fails when any of them grew.
- **No way around.** Don't write `eslint-disable` or `@ts-expect-error` to get through: `pnpm quality` counts them too.
- `pnpm format` lays the code out, and `pnpm unused` finds what nothing uses: delete it.

## Screens: loading, saving, undo

There is one way to do each, and ESLint refuses the others.

- **Load** with `useLoaded(address or function)`: it gives `data`, `error` and `reload`. While `data` is null show `<Loading error={error} onRetry={reload} />`, which is the grey shapes or why it failed with "Try again". Something the page works without goes through `useErrorToast(error)`. A function given to it stays the same between renders.
- **Do** what a form or dialog does with `useAction()` (`busy`, `error` for `<ErrorMessage>`, `run(work, otherwise)`), and what a button on a page does with `useToastAction()`, which says the failure in a toast. A dialog with one form uses `useSaving()`. No `try`/`catch` around an API call just to show its error.
- **Undo** with `useUndoChange(reload)` for a change in the history (`change_id`, or `findChangeEntry()`), or `useUndoToast()` when putting it back takes something else.
- **Say why** something failed with `errorText(error, otherwise)`; tell one refusal from the others with `failedWith(error, code)`.
- **Leave** for a page that starts afresh (another session or wedding) with `await leaveFor(path)`; the button stays busy until the browser has gone.
- **A PDF** is a `<PdfButton make={…}>`.

## Refusals

- What the app refuses is in one catalogue, `src/shared/domain/refusals.ts`: a code, and its English text with `{names}` for the values. The server throws `refuse(status, "code", { values })`, a schema says `REFUSALS.code` or `said("code", { values })`, and the answer holds both the text (`detail`) and the code (`refusals`).
- A new reason gets a code there and its Romanian text in `src/shared/i18n/ro/`. Never write a sentence into `new HttpError(…)` when a screen can cause it: `tests/app/server-messages.test.ts` fails on it.
- Screens show it with `errorText(error)`, or `refusalText({ code, values })` when they find the problem themselves. Never compare sentences: use `failedWith(error, "code")`.
- A code is part of the API: don't rename one.

## API comments

Every exported handler in `src/app/api/**/route.ts` has a `/** … */` comment that `next-openapi-gen` turns into its entry in `docs/openapi.json`. When you add or change a route, write or correct its comment, run `pnpm api:definition` and commit the file it writes. `tests/app/openapi.test.ts` fails on a missing or outdated one, and every answer a test gets through `call()` is checked against it.

```ts
/**
 * Change a guest
 *
 * Fields left out stay as they are.
 *
 * @operationId updateGuest
 * @tag Guests
 * @path idParams
 * @header openWeddingHeader
 * @body guestUpdateSchema required
 * @response 200:guest:Done.
 * @responseSet wedding,invalid
 * @add 404:errorAnswer:No such guest.
 */
```

- The first line says what it does; the paragraph after it is for whoever calls the API. Notes about the code go inside the function, as `//` comments.
- `@operationId` is unique, and `@tag` is one already in use when it fits.
- `@body` names the zod schema the route reads (`src/shared/domain/schemas/`, `src/server/auth/schemas.ts`), `@response` one in `src/server/openapi/answers/` (`guest[]` for a list), `@path`, `@query` and `@header` one in `src/server/openapi/params.ts` (`paginationSchema` for a page of a list). Schemas are found by their exported name, so a name is exported only once.
- `@responseSet` lists the usual refusals: `account` (signed in, any wedding) or `wedding` (about the open wedding, always with `@header openWeddingHeader`), and `invalid` when it takes a body or parameters. A route that works signed out has `@auth none` instead of the first two.
- `@add` gives any other refusal with its reason, on one line and without commas or `@`: the generator cuts the text there.
- `@openapi-override {…}` (JSON, last in the comment) is for what the tags can't say: files, and a body on DELETE.
- A route file outside `src/app/api` (a file the app serves, such as `/sw.js`) isn't part of the API: add its address to `ignoreRoutes` in `openapi-gen.config.mts`.
- Handlers made by a shared function are exported one by one (`export const GET = routes.GET;`), so each has its own comment.
- The generator loads the files in `src/server/openapi/`, `src/shared/domain/schemas/` and `src/server/auth/schemas.ts` without knowing the `@/` alias: import values there by relative path (types may use `@/`), and nothing that opens the database.
- It prints a "Could not convert the output" warning for each schema that transforms what it reads. Those are expected; the test fails on any other.

## Design system

The app's look is defined by the "Gather" design system, kept in Claude as a Design System artifact (https://claude.ai/artifact/Xec5scvW7Ye6WGXc4Qj9mT) and mirrored file for file in `docs/design-system/`. The two must stay in sync; `docs/design-system-sync.md` says how.

- Read `docs/design-system/README.md` before any UI work (screens, components, styles, icons, PDFs that copy the screen look), then the README of each component you touch in `docs/design-system/components/`. Follow it: colours, type, radii, shadows and spacing come from its tokens (`tokens.json`, named like the CSS custom properties in `src/shared/styles/tokens.css`), statuses use the fixed `tint-*` meanings, text follows its content rules, motion stops under `prefers-reduced-motion`.
- Never write a colour outside `src/shared/styles/tokens.css`, `dark.css` and the two palette files next to them (PDFs and the theme colour read `src/shared/appearance/palette.ts`). A new colour token needs its light and dark values both there (`tokens.css` and `dark.css`) and in `tokens.json`; `tests/app/colour-tokens.test.ts` checks this. `forest`, `sidebar` and `danger-fill` are grounds only: for text, lines and icons on cards use `forest-ink`, `link` or `danger`.
- Don't invent a new colour, size or pattern when the system has one. When the work truly needs something new (a token, a status tint, a component, an icon) or changes an existing one, add or change it in the design system in the same PR: update `docs/design-system/` (the README, `tokens.json`, the component's README and `preview.html`, `components/bundle.css`) so it describes the app as it will be after the merge.
- Then bring the Claude artifact level with the repo, as `docs/design-system-sync.md` describes. If you can't reach the artifact from your session, say so in the PR description and list the files Andrei has to bring over.
- If the artifact has changed and the repo hasn't (someone edited it in Claude), sync the artifact into the repo first, in its own PR or as the first commit of yours, before building on it.
- Changes only under `docs/` go on a `quiet/` branch with a `docs:` title; a PR that changes app files and the design system together uses the app change's branch and type.

## Authentication

- `respond()` in `src/server/http.ts` requires a valid session for every API route; only pass `{ public: true }` for routes that must work signed out (login, sign-up, logout, health).
- `src/proxy.ts` only checks that the session cookie exists (redirect/401). It must not import database code; shared constants live in `src/server/auth/cookie.ts`.
- Passwords: `src/server/auth/password.ts` (scrypt). Never log, return or store plain passwords or session tokens; the `sessions.id` column holds the token's SHA-256.
- Anyone can sign up (`/sign-up`). Such an account has `users.signed_up = 1` and is its person's alone: a wedding's admin may never replace its password or delete it, since anyone can make a wedding and add others to it.
- People get into a wedding through one-time invite links (`src/features/weddings/server/invites.ts`). Only the master account adds anyone by username, replaces a password or lists accounts. Nobody else may learn of an account they share no wedding with, from a list, a name in the history or an error message.
- Tests sign in through `tests/support/accounts.ts`; `tests/support/setup.ts` mocks `next/headers` cookies with an in-memory jar.

## Database

- One code path for SQLite and PostgreSQL via Kysely. `DATABASE_URL` picks the dialect (`src/server/db/config.ts`). Production runs PostgreSQL 18 (Neon), and so do the tests: change the version in `docker-compose.yml` only together with production's. Use `getDb()` from `src/server/db`; never create another Kysely instance in app code.
- Write SQL that runs on both: no `ilike` (use `lower(...) like ... escape`), no dialect-specific types in queries. Booleans are stored as 0/1 on SQLite: write `0 | 1`, read with `Boolean()`. `count()` returns a string on Postgres: wrap it in `Number()`.
- Schema changes: add a file of its own in `src/server/db/migrations/`, exporting `up` and `down`, list it in `STEPS` (`index.ts` there), and branch on `dialect` only where the DDL differs. Never edit a migration that has already run.
- Multi-row changes (guest pairing, deletes) run inside `db.transaction()`; throwing an `HttpError` rolls the change back.
- Update schemas must not use `.default()`. A default would overwrite stored values on PATCH.
- Every write must be recorded in the change history (`src/server/audit/`): use `audited()` or `snapshot()` + `recordChange()` inside the same transaction, so Undo can restore it. Guests are the exception: whoever leaves the guest list is erased from the history in the same transaction (`forgetGoneGuests()` in `src/server/db/forget-guests.ts`), so call it wherever a guest is deleted. A new table that holds planning data goes into `AUDITED_TABLES` (`src/server/audit/snapshots.ts`) and `BACKUP_TABLES` (`src/server/db/copy.ts`).
- Several weddings ("events") share the database. Every table in `AUDITED_TABLES`, and `audit_log`, has an `event_id`, and the Kysely plugin in `src/server/db/event-scope.ts` adds it to every query and new row from the signed-in user's open wedding (`Actor.eventId`). So services never mention it, and a query without a wedding throws. A new planning table gets the column in its migration (not null, references `events`, indexed; unique rules per `event_id`); `tests/weddings/database-guard.test.ts` checks that. Add the new resource to that file's `planWedding()` too.
- The plugin can't see into raw SQL: never name a planning table inside `` sql`…` ``. `acrossEvents(db)` skips the plugin; use it only for what is about no wedding in particular (finding an RSVP link's wedding, the storage cap, backups), never to answer a request about one.
- Roles and the receipts permission belong to a membership (`event_members`), not to the account: read them from `currentActor()`. `users.role` and `users.receipts` are no longer used.
- One account is the master (`users.master`): admin of every wedding, member or not, and the only one that manages all accounts (`src/features/accounts/server/accounts.ts`). Read it from `currentActor().master`, set for every signed-in route. Rules that limit what an admin may do to others' weddings or accounts let it through; nobody else may replace its password or delete it. When there is none, the next person to sign in becomes it (`claimMaster()`), so nothing in the app may leave the server without one.
- What is about the signed-in person and not the open wedding (listing, making, opening or leaving weddings) passes `{ anyWedding: true }` to `respond()`: it works with no wedding open, and planning tables are out of its reach. Such a service checks the membership itself (`src/features/weddings/server/weddings.ts`). The owner of a wedding (`events.created_by`: whoever made it or was handed it) stays one of its admins.
- Public routes (RSVP links) pass `{ public: true, actor }` to `respond()` and count bad tokens with `src/server/auth/throttle.ts`; they must never return phone numbers, gifts or other guests' data. They find the wedding from the link and run the rest inside `runAs({ …, eventId })`.

## Search engines and link previews (SEO)

Strict rules, for every task that adds, moves or changes a page, a public text or a picture. `src/shared/site.ts` holds what they need, README.md ("Search engines and link previews") says how it works, and `tests/app/seo.test.ts` and `e2e/seo.spec.ts` enforce what can be checked. Never loosen those tests to get a page through.

**Private stays private.** This comes before being found.

- Every page is `noindex` by default (the root layout). Only `searchablePage()` opens one, and only a page that is open to everyone and holds nothing about a person, a wedding or an account. Opening another page to search engines is Andrei's decision: ask him first.
- RSVP links, invite links and the API send `X-Robots-Tag: noindex, nofollow` (`next.config.ts`) besides the page's own tag. A new kind of private link gets both, in the same PR, before it is ever sent to anyone.
- Never list a private address in `robots.ts` to "hide" it: a search engine that can't open a page doesn't see its `noindex`, and may still list the address. Never put one in the sitemap, a canonical address or a public page.
- Titles, descriptions, preview pictures and their addresses never hold a name, a date, a place, a token or anything else from the database: chat apps and robots read them without signing in. So no `generateMetadata()` on a private link's page.

**Every page search engines may list** (`SEARCHABLE_PAGES`):

- exports `searchablePage(path, { title, description })`, is let through signed out by `src/proxy.ts`, and is in the sitemap (which reads the same list);
- has a title of its own, up to 60 characters, that says what the page is and names the app; and a description of its own, 70 to 160 characters, that says what the visitor gets. Both in the page's language (Romanian, with full diacritics, for every page but `/en`), by the design system's content rules;
- has one canonical address, without a query: `?next=…` and the like are never pages of their own;
- has exactly one `<h1>`, headings in order, `alt` text on every picture that means something, and links that are real `<a href>` whose text says where they go;
- has its text in the HTML the server sends, not only after the script runs or after a call to the API;
- if it exists in more than one language, has an address for each and names them all, itself included (`languagesOf()`); its text comes from `translator(lang)`, never from `t()`, which is Romanian on the server;
- stays fast: no new font, script or large picture on it without a reason in the PR, sizes set on pictures so nothing jumps.

**The home page and the demo** (`/`, `/en`, `/demo`) show invented data only: never a real couple, guest, vendor or picture of one, Andrei's own wedding included. The demo is the app's real screens with `src/features/demo/model/demo.ts` answering for the API in the visitor's browser.

- A new or changed API call that a planner page makes needs its answer there, and a new planner page a folder in `src/app/demo/`; `tests/demo/answers.test.ts` compares the fields with the server's. What can't work without an account says so.
- Link between planner pages with `PlannerLink`, which stays inside the demo.
- When a screen shown on the home page changes its look, take its pictures again with `pnpm home:pictures`. When a feature is added or dropped, check what the home page says about it.

**Links people send.** A public page that people share has a preview made with `linkPreview()`. Pictures are 1200x630, under 300 KB, in `public/`, and excluded in the matcher of `src/proxy.ts`, like `robots.txt` and `sitemap.xml`.

**Honest text only.** Say only what the app does today. No invented numbers, reviews, awards, prices or "free" that Andrei hasn't stated; no hidden text, keyword lists, pages made only for robots, text that differs between robots and people, or instructions aimed at AI assistants. Structured data (schema.org) only for what is visible on that page.

**Addresses** come from `SITE_URL`, never written out in code. A public page that moves gets a permanent redirect from its old address in the same PR.

**Before finishing**, look at what the production build really sends, signed out and without JavaScript (`curl -s localhost:3000/<page>`): title, description, canonical, robots and preview tags. Check rules of Google's that you rely on in [its documentation](https://developers.google.com/search/docs), not from memory. Say in the PR which public texts changed, old and new, in one line each.

## Privacy notice

The page at `/privacy` (`src/features/privacy/ui/PrivacyNotice.tsx`, its parts in `ui/notice/`, Romanian text in `src/shared/i18n/ro/privacy.ts`) tells people, as GDPR requires, what the app does with their data. It must always match what the app really does.

- In every task, check whether your change makes it wrong or incomplete. Review the whole notice when a change:
  - stores, shows, exports or shares something new about a person (guests, members, suppliers), or stops doing so;
  - changes who can see data, how long it is kept, or how it is deleted, corrected or exported;
  - adds, drops or moves a service that receives data (hosting, database, file storage, analytics, monitoring, sign-in, email), or changes what is sent to it;
  - adds or changes a cookie or anything else kept in the browser (`tests/app/privacy.test.ts` fails on one the notice doesn't name), or needs the visitor's consent;
  - uses data for a new purpose.
- Update the notice in the same PR, in both languages, and the `UPDATED` date in the component. Say only what the code does; don't promise what isn't built.
- Andrei must read and approve every change to its text before it goes live. Start the PR description with "Privacy notice changed: Andrei has to approve the text", quote the old and new sentences in Romanian and English, and tell him when you hand the PR over. Never merge such a PR, or turn on auto-merge, without his approval of that text.
- When you reviewed it and nothing had to change, say so in one line of the PR description.
- It isn't legal advice: put any legal question the change raises to Andrei instead of deciding it.

## Branches, PRs and versions

PRs are squash-merged, and the PR title becomes the commit on `main`. release-please (`.github/workflows/release.yml`) reads those titles and keeps one open "chore(main): release X.Y.Z" PR with the next version; merging that PR tags and publishes the release. Title every PR as a Conventional Commit, and name the branch to match (the PR title check enforces it).

GitHub only accepts new branches named `feature/<short-name>`, `bugfix/<short-name>`, `hotfix/<short-name>` or `quiet/<short-name>` (one level, no further `/`); any other name, `claude/…` included, is rejected on push. Agents that create their own branch name must use one of these. Dependabot's and release-please's branches are the only exceptions. `main` takes changes only through a squash-merged PR whose checks pass, and `v*` tags can't be moved or deleted.

- `bugfix/<short-name>` or `hotfix/<short-name>`, title `fix: ...`: fixes something broken (a bug, a crash, a wrong number). Patch bump, `v1.4.2` → `v1.4.3`. Use `hotfix/` for an urgent fix to production, `bugfix/` for any other fix. To ship a hotfix right away, merge it and then the release PR: production (Vercel) only deploys release PR merges.
- `feature/<short-name>`, title `feat: ...`: new features and changes to how the app works. Minor bump, `v1.4.2` → `v1.5.0`. Refactors, tooling, tests and other config changes also go on `feature/` branches, titled `refactor:`, `build:`, `test:`, `ci:` or `chore:`: those make no release on their own.
- `quiet/<short-name>`, title `docs:`, `ci:` or `chore:`: changes that don't affect the app at all: README, AGENTS.md, CHANGELOG.md, other `.md`/`.txt` files, `LICENSE`, `docs/`, anything under `.github/` (workflows, Dependabot config), `vercel.json`, `sonar-project.properties` and `release-please-config.json`. No tests run, no new version and no Vercel preview. CI fails the PR if it touches any other file; move that work to a `feature/` or `bugfix/` branch.
- Add `!` to the type (`feat!: ...`, `fix!: ...`) only for a change that breaks something for whoever uses the app or its data: a removed feature, an API change old clients can't follow, a data migration that can't be undone. Major bump, `v1.4.2` → `v2.0.0`. Never add it on your own judgement without saying so in the PR.
- Never edit the version in `package.json`, `sonar-project.properties`, the release badge in `README.md` or `.release-please-manifest.json`, create `v*` tags or releases by hand: the release PR does it.
- For release notes beyond the generated list, edit that version's section in `CHANGELOG.md` on the release PR's branch just before merging it (release-please rewrites the file whenever another PR merges first).
- CI skips its checks, tests and SonarQube on the release PR itself (it only changes the version and changelog), but runs them again when it's merged: the release report reads that run. After any other merge into `main`, CI runs them only if `main` had changed since the PR was tested (the Scope job in `ci.yml` compares the exact contents, texts such as this one apart). A PR updated with nothing but new texts from `main` isn't tested again either.

PR titles (they set the version and become the changelog line):

- Form: `type: description` or `type(area): description`, with `!` before the colon for a breaking change. Types: `feat`, `fix`, `perf`, `revert` (these release), `refactor`, `docs`, `test`, `build`, `ci`, `chore`, `style` (these don't). Examples: `feat: add seating plan export to PDF`, `fix(rsvp): children's menus not saved`, `docs: explain the backup command`.
- Write the description for someone reading the release notes: what changed for the user, in lower case, imperative, no trailing period. Not "updates" or "fix bug".
- Pick the type for what the PR does, not for the size of the change; a PR that mixes a feature and a fix is `feat:`. If a PR's type is unclear, split it.
- Only the PR title counts: commit messages inside the PR can be anything, since the PR is squash-merged. Merge PRs with "Squash and merge", never with a merge commit or rebase, or release-please misses them.
- After every push to a PR, read the review comments from `github-advanced-security[bot]` (CodeQL code scanning: `gh api repos/{owner}/{repo}/pulls/<n>/comments`) and fix each valid one in the same PR before calling it done. If one is a false positive, say why in a reply to that comment instead of leaving it unanswered.
- When the "PR title" check fails, fix the title (`gh pr edit <n> --title "..."`), or the branch name if the branch is the wrong kind; no new commit is needed.
- Don't edit, close or merge the release-please PR ("chore(main): release X.Y.Z") unless asked: merging it publishes a release.

## Project board

Work is tracked on the GitHub project board linked to this repository (the repo's Projects tab). The board adds every new issue and PR from this repository on its own and moves it to Done when it is closed or merged, so don't add or move items by hand.

- Record new ideas, bugs and to-dos as issues in this repository, labelled `enhancement` or `bug`. Things only Andrei can do outside the code (Vercel or Neon settings, production accounts, GitHub settings) get the `to do: Andrei` label and are assigned to him.
- Before starting work, look for an open issue that covers it. When a PR finishes an issue, put `Closes #<n>` in the PR description so the merge closes it.

## Tests

- A new feature comes with the tests it needs: a Vitest test in `tests/` for rules, calculations and API behaviour, a Playwright test in `e2e/` only for a flow a user clicks through that a unit test can't cover. Test what could break, not every line; a feature with no logic of its own (a label, a style, a link) needs none.
- A bug fix gets a test that fails without the fix, when one can be written in reasonable effort.
- When a change alters behaviour that a test checks, update that test to the new behaviour. Don't touch tests the change doesn't affect, and don't rewrite or reorganise passing tests for style.
- A test sits in `tests/<feature>/`, named like the folder in `src/features` (`app`, `server`, `shared` and `ci` for the rest), one subject per file. What several features' tests need is in `tests/support/`: `call()` and `ok()` name a route by its short name there (`routes.ts`; add a new route to it), `accounts.ts` signs people in, `databases.ts` makes an old database to migrate. What one feature's tests share is a plain `.ts` file next to them.
- No tests for the framework or libraries themselves, no duplicates of an existing test with other data, no snapshot tests of whole pages.
- Never delete, skip or loosen a test to make it pass; fix the code, or, when the old behaviour was intended to change, update the test and say so in the PR.

## Verification

- `pnpm test` (SQLite) and `TEST_DATABASE_URL=postgres://… pnpm test` (Postgres; `pnpm db:postgres` provides one, name a database ending in `_test`: each worker makes its own next to it, `…_test_1` and so on, and drops them at the end).
- `pnpm test:e2e` (Playwright; it builds the app itself, `E2E_SKIP_BUILD=1` reuses the last build): browser tests in `e2e/` on desktop Chrome and iPhone Safari (WebKit), against a fresh SQLite database with made-up guests (`e2e/mock-data.ts`). Write them against what users see (roles, labels, the Romanian text through `ro()` in `e2e/helpers.ts`), and give new test data a `uniqueName()` so tests can run in parallel. CI splits them into five shards on five machines, each with its own fresh database, and merges the reports (`playwright.merge.config.ts`), so a test must never count on data another test made.
- `pnpm lint`, `pnpm typecheck`, `pnpm build` before finishing.
