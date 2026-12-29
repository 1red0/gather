# Claude Code notes

@AGENTS.md

AGENTS.md (imported above) holds the project rules: structure, auth, database,
tests, branches and PR titles. Follow it first. This file only adds what a
Claude Code session needs on top; don't copy rules from AGENTS.md into here.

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
| `pnpm test --coverage` | Coverage report in `test-results/coverage`; CI fails under 80% |
| `pnpm test:e2e` | Playwright (builds the app; `E2E_SKIP_BUILD=1` reuses the last build). Run `pnpm exec playwright install chromium webkit` once first |
| `pnpm build` | Production build |
| `pnpm api:definition` | Write `docs/openapi.json` from the comments above the routes (AGENTS.md, "API comments"), after changing the API |
| `pnpm db:postgres` | Start the local PostgreSQL container (`docker-compose.yml`) |
| `pnpm db:migrate` / `db:backup` / `db:restore` | Migrations, backup to SQLite, restore (`db:restore` without `--yes` only previews) |
| `pnpm user:add <name>` | Create an account (also `user:passwd`, `user:role`, `user:remove`, `user:list`) |

`pnpm dev` and the `scripts/*` commands read `.env.local` (then `.env`);
variables already set in the shell win (`scripts/load-env.ts`).

## Definition of done

Run these, in order, and read the output before saying the work is finished:

1. `pnpm format`, then `pnpm lint`, `pnpm unused` and `pnpm quality`
2. `pnpm typecheck`
3. `pnpm test` (and the PostgreSQL run when the change touches queries,
   migrations or services)
4. `pnpm test:e2e` when the change affects a screen or a user flow
5. `pnpm build`

Report anything you could not run (no Docker, no browsers) instead of
assuming it passes. For changes only under `.github/`, see "CI" below.

## Git and PRs

- Start from an up-to-date `main` on a new branch with an allowed prefix:
  `feature/`, `bugfix/`, `hotfix/` or `quiet/` plus one short name, no
  further `/`. Pick the prefix by AGENTS.md's table; a `quiet/` branch that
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

## CI

Workflows in `.github/workflows/`:

- `ci.yml`: Workflows (checks the workflows themselves, on every PR); Scope (skips the rest for `quiet/` and release PRs, and for a
  merge or an updated PR whose exact code, texts apart, a PR run already tested), Lint, typecheck, build;
  Tests (SQLite); Tests (PostgreSQL); SonarQube (quality gate, coverage from
  the SQLite run; skipped on Dependabot's PRs); End-to-end tests
  (Playwright). Not required checks: on PRs, Mark the code as tested; on
  `main`, Publish reports (GitHub Pages).
- `pr-title.yml`: Conventional title, checked against the branch type.
- `codeql.yml`: CodeQL code scanning on every PR, a required check like the
  others.
- `zap.yml`: ZAP attacks a copy of the app on the runner once a day, never on
  a PR. `.github/zap/` holds what it
  records and scans. The repository is public: findings go only to
  Security -> Code scanning, and an issue links to them without details.
  Never print one in a log or describe an unfixed one in a PR, issue or commit.
- `release.yml` (release-please) and `release-report.yml` (adds test reports
  to a release, `scripts/ci/release-report.ts`).

Vercel CI runs the `turbo.json` tasks tagged `ci` (lint, typecheck, SQLite
tests) alongside these; it is not a required check. Tag a new script there
only if it runs on SQLite without secrets.

When editing workflows:

- Pin every third-party action to a full commit SHA with the version in a
  trailing comment (`uses: owner/action@<sha> # vX.Y.Z`); Dependabot
  (`.github/dependabot.yml`) keeps them current.
- A step with a decision in it (an `if`, a loop, reading JSON) is a function in
  `scripts/ci/`, run with `node scripts/ci/main.ts <command>` and tested in
  `tests/ci/`; the workflow only calls it. Those scripts use nothing but what
  comes with Node.js, so they run without installing the packages.
- Keep `permissions:` minimal, pass `${{ … }}` values to `run:` steps
  through `env:` rather than inline, and keep `persist-credentials: false`
  on checkouts that don't push.
- The workflows must pass `actionlint` and `zizmor --persona=pedantic .github`:
  the Workflows job in `ci.yml` runs both. Run them yourself first:
  `pip install --require-hashes -r .github/requirements.txt` in a virtual
  environment.
- Start a job that needs the packages with `./.github/actions/setup` after the
  checkout, and one that only runs `scripts/ci` with `./.github/actions/scripts`,
  never with steps of its own. Every job has a `timeout-minutes`, a
  `name`, and its own `permissions:`, each with a comment that says what for.
- A renamed job changes the name of a required check: tell the user to
  update branch protection.
