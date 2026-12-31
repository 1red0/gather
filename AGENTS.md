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

Gather is a wedding planner: guests, tables, budget, suppliers, tasks and RSVP links, for several weddings and people at once. Next.js, React and TypeScript, Kysely on PostgreSQL (SQLite in development), on Vercel. The interface is in Romanian and English; the code is in English.

These rules are for every agent and every task. The guides hold the rest: **read the ones your task touches before you write code.**

| Before you… | Read |
| --- | --- |
| look for where something is | [README.md, Project structure](README.md#project-structure) |
| write any code | [code-style.md](docs/guides/code-style.md) |
| add, move or split a file | [structure.md](docs/guides/structure.md) |
| change anything people see, one word or pixel included | [design.md](docs/guides/design.md) |
| work on a screen or its styles | [screens.md](docs/guides/screens.md) |
| write a text people read | [translations.md](docs/guides/translations.md) |
| add or change an API route or a refusal | [api.md](docs/guides/api.md) |
| write a query, a migration or a save | [database.md](docs/guides/database.md) |
| work on accounts, roles or signing in | [accounts.md](docs/guides/accounts.md) |
| add or change a page, a public text or a picture | [seo.md](docs/guides/seo.md) |
| touch anything about a person, or log something | [privacy.md](docs/guides/privacy.md) |
| write or repair a test | [tests.md](docs/guides/tests.md) |
| change a workflow | [ci.md](docs/guides/ci.md) |
| name a branch, open a PR, touch a release | [releases.md](docs/guides/releases.md) |

## Rules that always hold

- **Functions only**, small ones: a file has at most 300 lines, a function 60, a component 150, with a complexity of at most 10. Split by what a piece does.
- **Never worse.** ESLint, Prettier, Knip and TypeScript have no exceptions, and `pnpm quality` fails when any figure is worse than on `main`. Don't switch a rule off, loosen it, or raise a limit to get through. Leave what you touch a little better than you found it.
- **One way to do each thing.** Look for how the app does it already (`useLoaded`, `useAction`, `refuse`, `audited`) before writing another way.
- **Imports go one way:** `src/app` → `src/features` → `src/shared`, and `src/server` only from a feature's `server` folder.
- **Every wedding is on its own.** Never read or change planning data without its wedding, and record every write in the history.
- **The repository is public.** No secrets, no real people's names or data, and no word about an unfixed security problem in code, tests, commits, PRs, issues or logs.
- **Look at what you changed.** Open it, on a phone first, before you say that it's done: tests find a button by its name even when nobody can read it.
- **The guides stay true.** When a change makes one wrong, correct it in the same PR; CI checks that every file they name exists.

## Design system

The look comes from `docs/design-system/`, a copy of a Claude artifact that must stay in sync with it (`docs/design-system-sync.md`). Read its README before any work on a screen; [screens.md](docs/guides/screens.md) says the rest.

## Search engines and link previews (SEO)

Every page is hidden from search engines unless Andrei decided otherwise, and nothing public ever holds a name, a date, a place or a token. The strict rules are in [seo.md](docs/guides/seo.md).

## Privacy notice

The page at `/privacy` must always match what the app does. In every task, check whether your change makes it wrong. Andrei must read and approve every change to its text before it is merged: [privacy.md](docs/guides/privacy.md) says how.

## Decisions that are Andrei's

Ask first, and never do these on your own: change the privacy notice's text, open a page to search engines, publish the API, merge a release PR, add a service that receives data, delete or overwrite production data, or mark a change as breaking (`!`).

## Project board

Work is tracked on the GitHub project board linked to this repository (the repo's Projects tab). The board adds every new issue and PR from this repository on its own and moves it to Done when it is closed or merged, so don't add or move items by hand.

- Record new ideas, bugs and to-dos as issues in this repository, labelled `enhancement` or `bug`. Things only Andrei can do outside the code (Vercel or Neon settings, production accounts, GitHub settings) get the `to do: Andrei` label and are assigned to him.
- Before starting work, look for an open issue that covers it. When a PR finishes an issue, put `Closes #<n>` in the PR description so the merge closes it.

## Before you say it's done

Run these and read what they say, all of them:

1. `pnpm format`, `pnpm lint`, `pnpm unused`, `pnpm quality` and `pnpm typecheck`
2. `pnpm test`, and once more with `TEST_DATABASE_URL` when a query, a migration or a service changed
3. `pnpm test:e2e` when a screen or a flow changed
4. `pnpm build`

Say what you couldn't run instead of assuming that it passes.
