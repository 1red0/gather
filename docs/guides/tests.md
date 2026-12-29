# Tests

Read this before writing, moving or repairing a test.

- A new feature comes with the tests it needs: a Vitest test in `tests/` for rules, calculations and API behaviour, a Playwright test in `e2e/` only for a flow a user clicks through that a unit test can't cover. Test what could break, not every line; a feature with no logic of its own (a label, a style, a link) needs none.
- A bug fix gets a test that fails without the fix, when one can be written in reasonable effort.
- When a change alters behaviour that a test checks, update that test to the new behaviour. Don't touch tests the change doesn't affect, and don't rewrite or reorganise passing tests for style.
- A test sits in `tests/<feature>/`, named like the folder in `src/features` (`app`, `server`, `shared` and `ci` for the rest), one subject per file. What several features' tests need is in `tests/support/`: `call()` and `ok()` name a route by its short name there (`routes.ts`; add a new route to it), `accounts.ts` signs people in, `databases.ts` makes an old database to migrate. What one feature's tests share is a plain `.ts` file next to them.
- No tests for the framework or libraries themselves, no duplicates of an existing test with other data, no snapshot tests of whole pages.
- Never delete, skip or loosen a test to make it pass; fix the code, or, when the old behaviour was intended to change, update the test and say so in the PR.

## Running them

- `pnpm test` (SQLite) and `TEST_DATABASE_URL=postgres://… pnpm test` (Postgres; `pnpm db:postgres` provides one, name a database ending in `_test`: each worker makes its own next to it, `…_test_1` and so on, and drops them at the end).
- `pnpm test:e2e` (Playwright; it builds the app itself, `E2E_SKIP_BUILD=1` reuses the last build): browser tests in `e2e/` on desktop Chrome and iPhone Safari (WebKit), against a fresh SQLite database with made-up guests (`e2e/mock-data.ts`). Write them against what users see (roles, labels, the Romanian text through `ro()` in `e2e/helpers.ts`), and give new test data a `uniqueName()` so tests can run in parallel. CI splits them into five shards on five machines, each with its own fresh database, and merges the reports (`playwright.merge.config.ts`), so a test must never count on data another test made.

## Browser tests that hold

- A test gets 30 seconds, and CI's iPhone WebKit is two to three times slower than Chromium: a new flow is a new test, not more steps in an old one.
- Tests share one database. Other tests' tables stand on the room plan too, so keep drags short, and find your own rows by their `uniqueName()`.
- Open a dialog with `openDialog(button, dialog)` and the phone's list of tables with `showTables()` (`e2e/helpers.ts`). A bare `isVisible()` right after a page loads is a race.
- Code inside `page.evaluate()` and `addInitScript()` runs in the browser: it can't use anything imported at the top of the test.
- Without WebKit on your machine, run `--project=desktop-chrome` and leave iPhone Safari to CI. The job's log has the whole report of a failure: `gh api repos/{owner}/{repo}/actions/jobs/<id>/logs`.
- After a failure run only what failed, then everything once at the end.
