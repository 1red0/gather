import { defineConfig } from "next-openapi-gen";

/*
 * How `pnpm api:definition` writes docs/openapi.json: from the comments above
 * the handlers in src/app/api and the zod schemas they name. The app doesn't
 * serve the file, so there is no documentation page and nothing in public/.
 */

const refused = (description: string) => ({
  description,
  content: { "application/json": { schema: { $ref: "#/components/schemas/errorAnswer" } } },
});

export default defineConfig({
  openapi: "3.1.0",
  info: {
    title: "Gather API",
    // The API's version, as in its paths. The app's changes with every release.
    version: "1",
    description:
      'The API of the Gather wedding planner. Sign in with `POST /api/auth/login`; the session cookie it sets goes with every other request. Planning data is always that of the wedding open in the session: an operation on it also answers 403 to someone who is in no wedding or, for a change, may only view this one, and 409 when another wedding is open than the one the request names. Everything but signing in answers 403 until a temporary password is replaced. Errors answer with `{ "detail": "…" }`, in English.\n\nWritten from the code by `pnpm api:definition`: don\'t edit it by hand.',
  },
  servers: [
    {
      url: "{address}",
      description: "Where the app runs.",
      variables: { address: { default: "http://localhost:3000" } },
    },
  ],
  security: [{ session: [] }],
  components: {
    securitySchemes: {
      session: {
        type: "apiKey",
        in: "cookie",
        name: "__Host-gather_session",
        description: "The session cookie. Over plain HTTP, in development, its name is `gather_session`.",
      },
    },
    // Named by `@responseSet`; a reason of the operation's own (`@add`) takes the place of one.
    responses: {
      401: refused("Nobody is signed in."),
      403: refused(
        "They still have a temporary password. On a wedding's data also: they are in no wedding, or may only view this one.",
      ),
      409: refused("Another wedding is open than the one the request names."),
      422: refused("The request isn't valid: `detail` says what is wrong."),
    },
  },
  responseSets: { account: ["401", "403"], wedding: ["401", "403", "409"], invalid: ["422"] },
  // Not src/app/api, so the paths keep the `/api` they start with.
  apiDir: "./src/app",
  routerType: "app",
  schemaDir: ["./src/server/openapi", "./src/shared/domain", "./src/server/auth"],
  schemaType: "standard-schema",
  // Parameters stand in each operation, not among the named schemas.
  excludeSchemas: ["*Params", "*Query", "*Header", "paginationSchema"],
  // The first is what the app's own pages report to the monitoring, refused from anywhere else;
  // the others are files of the installed app, outside src/app/api.
  ignoreRoutes: ["/api/monitoring", "/manifest.webmanifest", "/sw.js"],
  outputDir: "./docs",
  outputFile: "openapi.json",
});
