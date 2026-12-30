# The API

Read this before adding or changing an API route, or something the server refuses.

- `src/app/api/v1/**/route.ts` are thin: parse params/body, call a service, wrap with `respond()` from `src/server/http.ts`. Keep URL paths stable; they are the public API contract (shared with the old FastAPI version).
- The API is described in `docs/openapi.json` (OpenAPI), which `pnpm api:definition` writes with `next-openapi-gen` from the comment above each handler in `src/app/api` (see "API comments" below). Never edit it by hand. The app shows it to the master account at `/api-reference`, drawn by Scalar (`src/features/api-reference/`): opening it to anyone else is Andrei's decision. Scalar's own services (telemetry, AI, sending requests) and all it would keep in the browser stay off; `e2e/api-reference.spec.ts` checks it, so read its result when you update the package.

## Refusals

- What the app refuses is in one catalogue, `src/shared/domain/refusals.ts`: a code, and its English text with `{names}` for the values. The server throws `refuse(status, "code", { values })`, a schema says `REFUSALS.code` or `said("code", { values })`, and the answer holds both the text (`detail`) and the code (`refusals`).
- A new reason gets a code there and its Romanian text in `src/shared/i18n/ro/`. Never write a sentence into `new HttpError(…)` when a screen can cause it: `tests/app/server-messages.test.ts` fails on it.
- Screens show it with `errorText(error)`, or `refusalText({ code, values })` when they find the problem themselves. Never compare sentences: use `failedWith(error, "code")`.
- A code is part of the API: don't rename one.

## A form sent twice

On a bad connection a save can arrive while its answer gets lost. A form that adds a record names itself in the `X-Save-Id` header (`useAddOnce()`), the history keeps the name, and the same form sent again is refused with `savedBefore` and the id of what it added. A new route that adds a record only has to record it with `audited()` and say `@header newRecordHeaders`.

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
