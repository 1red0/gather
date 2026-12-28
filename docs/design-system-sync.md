# Keeping the design system in sync

The "Gather" design system lives in two places that must say the same thing:

- **In Claude:** the Design System artifact "Gather",
  https://claude.ai/artifact/Xec5scvW7Ye6WGXc4Qj9mT
  (slug `f8324cf2-dd83-4878-823e-5cc4b58b8dd2`). Andrei edits it there, and
  Claude sessions read it there.
- **In this repository:** `docs/design-system/`, a copy of the artifact's
  `project/` folder, file for file, with the same paths (the artifact's
  `project/README.md` is `docs/design-system/README.md`, and so on).

The rules agents follow are in AGENTS.md, under "Design system".

## Last sync

| | |
| --- | --- |
| Artifact version | `1798494050-57ee` |
| Synced on | 2026-12-28 |
| Direction | repo → artifact (only the required field is marked red; the artifact also holds the calendar page of `feature/wedding-calendar` and a line in `Button/README.md` from `feature/no-empty-downloads`, which those branches bring here) |
| App code it describes | branch `bugfix/mark-only-required-fields` (`RecordEditor.tsx`), on top of `main@8d2276e` |

Update this table every time you sync, in either direction.

## What is copied

Every text file under the artifact's `project/`: `README.md`,
`design-system.json` (the artifact's index), `tokens.json`,
`components/bundle.css`, each `components/<Name>/README.md` and
`preview.html`, and the `README.md` of each asset group.

Assets (pictures) are stored in the artifact's asset store and named by
`design-system.json` (`assetGroups`), not as files:

- **Logos** are copied into `docs/design-system/assets/Logos/`. They are the
  app's own `src/app/icon.svg` and `src/app/apple-icon.png`; when those
  change, copy them here and upload them to the artifact.
- **Icons** (79 SVGs) are not copied. They are drawn from the app's
  `src/components/Icons.tsx`, `EventInfo.tsx`, `MenuIcon.tsx` and `ThemeSwitch.tsx`, which stay
  the source. When an icon is added or changed in the app, upload the new SVG
  to the artifact's Icons group (24×24 viewBox, stroke `#203a2f`, width 1.7,
  round caps and joins, no fill) and list it in
  `docs/design-system/assets/Icons/README.md`.

The artifact's generated files (`tokens.css`, `api/…`, `manifest.json`) and
the Design System type's own files (`SKILL.md`, `artifact-type/`,
`index.html`) are not copied.

## Repo → artifact (after a PR changes `docs/design-system/`)

From a Claude session with the claude-artifacts tools:

1. Read the artifact's `SKILL.md` (the type's rules for editing a design
   system) and `list_files` to get the current version.
2. Compare each changed file with the artifact's copy. If the artifact
   changed since the last sync (version differs from the table above), merge
   those edits into the repo first, so neither side loses work.
3. Publish the changed files with `publish_files` (`as` =
   `project/<path>`, `mode: "patch"`, `base_version` = the version from
   step 1). When `tokens.json` changes, also update the artifact's
   `tokens.css` and `api/tokens.md` if it has them, as `SKILL.md` says.
   Send `design-system.json` last, read again right before, with only
   `lastChange` and the keys you changed updated.
4. Update the "Last sync" table here with the new version.

Without those tools, tell Andrei which files to bring over.

## Artifact → repo (after someone edits the design system in Claude)

1. `list_files` on the artifact; compare each `project/` file's `sha256`
   with `sha256sum` of the copy in `docs/design-system/`.
2. Copy each file that differs into `docs/design-system/` at the same path
   (`read_file` with `paths` saves them whole). Remove files the artifact no
   longer has.
3. If a change in the design system means the app should change too (a new
   token value, a renamed status), make that app change in the same PR, or
   say in the PR which screens no longer match.
4. Update the "Last sync" table and open a PR (`quiet/` with a `docs:` title
   when only `docs/` changes).
