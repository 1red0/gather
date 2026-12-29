# How the code is written

Read this before writing or changing any code.

The rules are in `eslint.config.mjs` and `quality.config.mjs`, all of them errors. CI fails on any of them.

- **Functions only.** No classes, except the two a library asks for (`EventScoper` for Kysely, `HttpError`). Pass what a function needs as arguments, and return a new value instead of changing the one you got.
- **Small pieces.** A file has at most 300 lines, a function 60, a component 150, with a complexity of at most 10. Split by what a piece does, and give it a name that says it.
- **Never worse.** No problem is left on a list of exceptions, so ESLint's `--suppress-all` and an `eslint-suppressions.json` are not a way out. `pnpm quality` compares the sizes, the exceptions, the style sheets, the lines written twice and the `as unknown as` with `main`, and fails when any of them grew.
- **No way around.** Don't write `eslint-disable` or `@ts-expect-error` to get through: `pnpm quality` counts them too.
- `pnpm format` lays the code out, and `pnpm unused` finds what nothing uses: delete it.

## One way: functions

- Data goes in as arguments and comes out as the answer. A function that only calculates stays apart from one that reads, saves or shows something, so that it can be tested without a browser or a database.
- Say what a thing is with a type and what can be done with it with functions beside it: `Entry` and `canBeUndone(entry, gone)` in `src/features/history/model/changes.ts`.
- State lives in React hooks and the database. The few variables of a module (the offer to install, the wedding a page shows) have one function that changes them.

## Splitting

Split by what a piece does, so that each name says what is inside. Never by length alone (`helpers2.ts`, `renderPart2`).

- **A long component:** what it knows goes to a hook (`useInvitation.ts`), each part of the page to a component named after what the person sees (`WordsForm`, `InvitationPicker`, `PickedPreview` in `InvitationSettings.tsx`).
- **A dialog for each question:** the page holds which one is open, and one component chooses (`MemberDialogs` in `Members.tsx`).
- **A long function on the server:** one function for each step, named by what it answers (`findSession`, `keepAlive`, `memberEvent` in `src/server/auth/session.ts`), and a short one that reads like the list of steps.
- **Many `if`s about one value:** a table (`DIRECTIONS` in `Sortable.tsx`, `COMMANDS` in `scripts/users.ts`), or a function that returns early. No nested `? :`.
- **More than four arguments:** one object, with a name for each.

## Types

- Lists may be shorter than you think: `list[0]` is `T | undefined`. Use `itemAt(list, 0)` (`src/shared/item-at.ts`) only where the item must be there, and handle `undefined` everywhere else. No `!`.
- An optional field left out and one set to `undefined` are different (`exactOptionalPropertyTypes`): write `field?: T | undefined` when callers may pass either.
- A value from outside (JSON, a caught error) is `unknown` until it is checked. No `any`; the database without the app's types is `AnyDb` (`src/server/db/any-db.ts`), for a table chosen while the app runs and for migrations.
- An empty function is `doNothing` (`src/shared/nothing.ts`).

## Comments

Say why, or what isn't visible in the code (a browser's bug, a promise the privacy notice makes). A comment that repeats the code is deleted; one that explains a hard function usually means the function should be split. Plain English, whole sentences.
