# CI and workflows

Read this before changing anything under `.github/` or `scripts/ci/`.

Workflows in `.github/workflows/`:

- `ci.yml`: Workflows (checks the workflows themselves and the files these guides name, on every PR); Scope (skips the rest for `quiet/` and release PRs, and for a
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
