# Gather: wedding planner

Plan guests, seating, venues, vendors and costs for a wedding. It is a Next.js
16 app with a JSON API under `/api/v1`, and it runs on **SQLite** or
**PostgreSQL**. It was ported from the Python/FastAPI version in
`../../python/wedding-planner`, and the API paths and rules are unchanged.

## Run it locally

Requirements: Node.js 22+ and pnpm.

```bash
pnpm install
pnpm dev
```

Open <http://localhost:3000>. With no configuration the app uses a SQLite file
at `data/wedding-planner.db`. The schema is created on the first request.

### Use PostgreSQL locally

```bash
pnpm db:postgres            # starts PostgreSQL 17 in Docker (docker-compose.yml)
cp .env.example .env.local
# in .env.local:
# DATABASE_URL=postgres://wedding:wedding@localhost:5432/wedding_planner
pnpm dev
```

`GET /api/health` shows which database the app is using.

### Bring over the data from the Python version

```bash
pnpm db:import-legacy ../../python/wedding-planner/database.db
```

The script writes into the database in `DATABASE_URL` (SQLite by default) and
keeps every record's ID. If the target already has data it stops; add
`--replace` to empty the target first.

## Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | SQLite at `data/wedding-planner.db` | `postgres://…` for PostgreSQL, or `file:./path.db` for SQLite. `POSTGRES_URL` is used if `DATABASE_URL` is not set. |
| `DATABASE_AUTO_MIGRATE` | `true` | Apply pending migrations on the first request. Set to `false` to migrate only with `pnpm db:migrate`. |
| `DATABASE_POOL_MAX` | `3` | Maximum PostgreSQL connections per server instance. |
| `APP_PASSWORD` | unset | Protects every page and API route with a browser password prompt (HTTP Basic Auth). |
| `APP_USERNAME` | unset | If set, the user name must match as well. |

`pnpm dev` and the `pnpm db:*` scripts both read `.env.local`.

## Deploy to Vercel

SQLite cannot run on Vercel because each function has its own read-only
filesystem. Production uses PostgreSQL, and the app refuses to start on Vercel
without one.

1. Push this folder to a Git repository and import it in Vercel. Vercel
   detects Next.js, so no settings are needed.
2. Add a database: **Storage → Marketplace → Neon** (or another Postgres
   provider) and connect it to the project. This sets `DATABASE_URL`. Use the
   pooled connection string.
3. Under **Settings → Environment Variables**, add `APP_PASSWORD`. Without it,
   anyone with the URL can read and change the guest list.
4. Deploy. The tables are created on the first request.
5. Optional: copy your existing data into the production database from your
   machine:

   ```bash
   DATABASE_URL="<the Neon connection string>" pnpm db:import-legacy ../../python/wedding-planner/database.db
   ```

Preview deployments use the same `DATABASE_URL` as production unless you give
them their own (Neon can create a database branch for each preview).

## Scripts

| Command | What it does |
| --- | --- |
| `pnpm dev` | Development server |
| `pnpm build` / `pnpm start` | Production build and server |
| `pnpm test` | API tests on a throwaway SQLite database. Set `TEST_DATABASE_URL=postgres://…` to run them on PostgreSQL; **that database is wiped**. |
| `pnpm lint` / `pnpm typecheck` | ESLint and TypeScript checks |
| `pnpm db:migrate` | Apply pending schema migrations |
| `pnpm db:import-legacy <file> [--replace]` | Import the Python version's SQLite database |
| `pnpm db:postgres` | Start the local PostgreSQL container |

## API

All endpoints are under `/api/v1` and exchange JSON. Errors look like
`{ "detail": "…" }`, as in the FastAPI version. List endpoints take `offset`
(default 0) and `limit` (1-1000, default 25).

| Resource | Endpoints |
| --- | --- |
| Guests | `GET/POST /guests`, `GET/PATCH/DELETE /guests/{id}`, `PATCH/DELETE /guests/{id}/partner`, `PATCH /guests/{id}/rsvp`, `GET /guests/by-name/{text}`, `/by-exact-name/{name}`, `/by-type/{type}`, `/by-side/{side}`, `/by-menu-type/{menu}` |
| Tables | `GET/POST /tables`, `GET/PATCH/DELETE /tables/{id}`, `GET /tables/available`, `/tables/available/{id}`, `/tables/occupancy/{id}`, `/tables/guests/{id}` |
| Venues | `GET/POST /venues`, `GET/PATCH/DELETE /venues/{id}` |
| Attire, decor, entertainment, photo + video | `GET/POST /attires`, `/decorations`, `/entertainments`, `/photo-videos`; `GET/PATCH/DELETE …/{id}`; `GET …/by-type/{type}` |

### Rules the API enforces

- Each table type has a fixed number of seats: 8, 10, 4 (parents) or 4
  (wedding party). There can be only one parents table and one wedding party
  table.
- There is at most one bride and one groom. They are created as a pair, are
  each other's plus-one, and cannot be unpaired.
- The bride, groom and godparents always RSVP yes and sit at the wedding party
  table, which must exist before they are added.
- A plus-one is a guest of their own. They follow their guest's type, side,
  table and RSVP, and they are deleted together with that guest.
- When a table is deleted, the guests seated at it become unassigned.

## Project layout

```text
src/app/(planner)/…      pages: dashboard, expenses, one per resource
src/app/api/v1/…         route handlers (thin: parse input, call a service)
src/components/          React UI (client components)
src/lib/db/              Kysely setup, SQLite/Postgres selection, migrations, table types
src/lib/domain/          enums and zod validation schemas
src/lib/services/        business rules (guests, tables, generic CRUD)
src/lib/client/          browser-side helpers: API client, resource config, expense maths
src/proxy.ts             optional password protection
scripts/                 migrate and legacy-import CLIs
tests/                   API tests (Vitest)
```
