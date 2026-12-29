# Claude Code notes

@AGENTS.md

AGENTS.md (imported above) holds the project rules and says which guide in
`docs/guides/` to read before which work: read those too, they aren't loaded by
themselves. This file only adds what a Claude Code session needs on top; don't
copy rules from them into here.

## Before writing code

- Next.js here is 16.x and differs from your training data: read the relevant
  guide in `node_modules/next/dist/docs/` before touching routing, proxy,
  caching or config.
- Don't remove or reword the block at the top of AGENTS.md: `next dev`
  rewrites it (see AGENTS.md). Commit it as it is.
- Requirements: Node.js 26 and pnpm (version pinned in `package.json`
  `packageManager`). Use `pnpm`, never npm or yarn.
- README.md documents the features, the API and the configuration variables;
  check it before guessing how something behaves.

## Commands

| Command | What it does |
| --- | --- |
| `pnpm dev` | Dev server (SQLite at `data/wedding-planner.db` unless `DATABASE_URL` is set) |
| `pnpm lint` / `pnpm typecheck` | ESLint / `tsc --noEmit` |
| `pnpm unused` | Knip: files, exports and packages nothing uses |
| `pnpm quality` | Fails when any figure (long files, long functions, listed problems) is worse than on `origin/main` |
| `pnpm format` / `pnpm format:check` | Prettier writes the code's layout / only checks it (CI does) |
| `pnpm test` | Vitest on a throwaway SQLite database (`tests/**/*.test.ts`) |
| `TEST_DATABASE_URL=postgres://…/<name>_test pnpm test` | Same tests on PostgreSQL. Each worker makes a database of its own there, `<name>_test_1` and so on, and **drops any that has that name** |
| `pnpm test --coverage` | Coverage report in `test-results/coverage`; CI fails under the floor in `vitest.config.mts` |
| `pnpm test:e2e` | Playwright (builds the app; `E2E_SKIP_BUILD=1` reuses the last build). Run `pnpm exec playwright install chromium webkit` once first |
| `pnpm build` | Production build |
| `pnpm api:definition` | Write `docs/openapi.json` from the comments above the routes (docs/guides/api.md), after changing the API |
| `pnpm db:postgres` | Start the local PostgreSQL container (`docker-compose.yml`) |
| `pnpm db:migrate` / `db:backup` / `db:restore` | Migrations, backup to SQLite, restore (`db:restore` without `--yes` only previews) |
| `pnpm user:add <name>` | Create an account (also `user:passwd`, `user:role`, `user:remove`, `user:list`) |

`pnpm dev` and the `scripts/*` commands read `.env.local` (then `.env`);
variables already set in the shell win (`scripts/load-env.ts`).

## Git and PRs

- Start from an up-to-date `main` on a new branch with an allowed prefix:
  `feature/`, `bugfix/`, `hotfix/` or `quiet/` plus one short name, no
  further `/`. Pick the prefix by docs/guides/releases.md; a `quiet/` branch that
  touches app files fails CI.
- The PR title is the Conventional Commit that lands on `main` and sets the
  version; it must match the branch type. Commit messages inside the PR are
  free-form.
- Commit or push only when the user asks. Never edit versions, create `v*`
  tags or releases, or touch the release-please PR.
- Use `gh` for PRs, checks and repo settings. If `gh`, `node` or `pnpm` seem
  missing, look in Homebrew's bin (`/home/linuxbrew/.linuxbrew/bin` on Linux)
  before concluding they aren't installed.

## Secrets and configuration

- Never hardcode credentials, tokens or passwords in code, compose files,
  workflows or docs, not even throwaway development ones.
- Local settings live in the gitignored `.env.local` (`.gitignore` ignores
  `.env*` except `.env.example`). The local PostgreSQL credentials
  (`POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`) come from there and
  are used by `pnpm db:postgres` through `docker-compose.yml`.
- `.env.example` holds placeholders only. When you add a variable, add a
  placeholder there and a row to the Configuration table in README.md.
- Never print, log, commit or paste the values in `.env.local` (including a
  `VERCEL_OIDC_TOKEN` pulled by the Vercel CLI). Mention variables by name.
- CI secrets live in GitHub Actions secrets (`SONAR_TOKEN`,
  `RELEASE_PLEASE_TOKEN`). The PostgreSQL test job uses a throwaway password
  generated per run, not a stored one.
