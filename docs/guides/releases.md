# Branches, PRs and versions

Read this before naming a branch, opening a PR or touching a release.

PRs are squash-merged, and the PR title becomes the commit on `main`. release-please (`.github/workflows/release.yml`) reads those titles and keeps one open "chore(main): release X.Y.Z" PR with the next version; merging that PR tags and publishes the release. Title every PR as a Conventional Commit, and name the branch to match (the PR title check enforces it).

GitHub only accepts new branches named `feature/<short-name>`, `bugfix/<short-name>`, `hotfix/<short-name>` or `quiet/<short-name>` (one level, no further `/`); any other name, `claude/…` included, is rejected on push. Agents that create their own branch name must use one of these. Dependabot's and release-please's branches are the only exceptions. `main` takes changes only through a squash-merged PR whose checks pass, and `v*` tags can't be moved or deleted.

- `bugfix/<short-name>` or `hotfix/<short-name>`, title `fix: ...`: fixes something broken (a bug, a crash, a wrong number). Patch bump, `v1.4.2` → `v1.4.3`. Use `hotfix/` for an urgent fix to production, `bugfix/` for any other fix. To ship a hotfix right away, merge it and then the release PR: production (Vercel) only deploys release PR merges.
- `feature/<short-name>`, title `feat: ...`: new features and changes to how the app works. Minor bump, `v1.4.2` → `v1.5.0`. Refactors, tooling, tests and other config changes also go on `feature/` branches, titled `refactor:`, `build:`, `test:`, `ci:` or `chore:`: those make no release on their own.
- `quiet/<short-name>`, title `docs:`, `ci:` or `chore:`: changes that don't affect the app at all: README, AGENTS.md, CHANGELOG.md, other `.md`/`.txt` files, `LICENSE`, `docs/`, anything under `.github/` (workflows, Dependabot config), `vercel.json`, `sonar-project.properties` and `release-please-config.json`. No tests run, no new version and no Vercel preview. CI fails the PR if it touches any other file; move that work to a `feature/` or `bugfix/` branch.
- Add `!` to the type (`feat!: ...`, `fix!: ...`) only for a change that breaks something for whoever uses the app or its data: a removed feature, an API change old clients can't follow, a data migration that can't be undone. Major bump, `v1.4.2` → `v2.0.0`. Never add it on your own judgement without saying so in the PR.
- When Andrei names the next version himself, a line `Release-As: 3.0.0` at the end of the squash commit's text makes the release PR take it. Only on his word.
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
