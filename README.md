# Gather: wedding planner

Plan guests, seating, venues, vendors and costs for a wedding. It is a Next.js
16 app with a JSON API under `/api/v1`, and it runs on **SQLite** or
**PostgreSQL**. It was ported from the Python/FastAPI version in
`../../python/wedding-planner`, and the API paths and rules are unchanged.

Besides guests, tables and vendors it has:

- **Seating plan**: drag guests onto tables (or tap a guest, then a table on a
  phone); plus-ones move together. Print it or download it as CSV.
- **Budget**: estimated costs, what is paid and still owed per vendor (with due
  dates), and money gifts from guests against the total.
- **To-do** list with deadlines; the dashboard shows what is coming up.
- **The event**: date, time and venue (its address and map link come from the
  Venues page), shown on every RSVP link before and after the guest answers.
- **RSVP links**: each invitation gets a private link where guests answer and
  pick their menu, without an account.
- **History**: every change with who made it, and an Undo button.
- **CSV exports** of the guest list and seating plan.
- **Romanian and English**: Romanian by default; the RO/EN switch (sidebar,
  sign-in page, RSVP page) is remembered in a cookie.

## Run it locally

Requirements: Node.js 22+ and pnpm.

```bash
pnpm install
pnpm dev
```

With no configuration the app uses a SQLite file at `data/wedding-planner.db`,
and the schema is created on the first request. Create an account, then open
<http://localhost:3000> and sign in:

```bash
pnpm user:add anna          # asks for the password (at least 10 characters)
```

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

`pnpm dev` and the `pnpm db:*` scripts both read `.env.local`.

## Accounts and sign-in

Every page and API route requires a signed-in user. Only `/login`,
`/api/auth/*` and `/api/health` are public. There is no public sign-up page:
accounts are managed from the command line, against whatever database
`DATABASE_URL` points to (your local file, or production on Vercel).

| Command | What it does |
| --- | --- |
| `pnpm user:add <name>` | Create an account. Prompts for the password twice. |
| `pnpm user:passwd <name>` | Set a new password and sign that user out everywhere. This also clears a lockout. |
| `pnpm user:remove <name>` | Delete an account and its sessions. |
| `pnpm user:list` | List accounts, their last sign-in, and whether they are locked. |

Passwords are never stored. When a password is set, the app stores only a
salted scrypt hash (N=2^15, r=8, p=1). When the user signs in, they get a
random 256-bit session token. It is kept in an `HttpOnly`, `SameSite=Lax`
cookie (also `Secure` and `__Host-` prefixed in production), and the database
keeps only its SHA-256. Sessions last 30 days and are extended while the app is
in use. After 5 wrong passwords an account is locked for 15 minutes. Unknown
usernames get the same answer as wrong passwords, so the error reveals
nothing about which accounts exist.

## Deploy to Vercel

SQLite cannot run on Vercel because each function has its own read-only
filesystem. Production uses PostgreSQL, and the app refuses to start on Vercel
without one.

1. Push this folder to a Git repository and import it in Vercel. Vercel
   detects Next.js, so no settings are needed.
2. Add a database: **Storage → Marketplace → Neon** (or another Postgres
   provider) and connect it to the project. This sets `DATABASE_URL`. Use the
   pooled connection string.
3. Deploy. The tables are created on the first request.
4. Create your account in the production database, from your machine:

   ```bash
   DATABASE_URL="<the Neon connection string>" pnpm user:add <your-name>
   ```

5. Optional: copy your existing data there too:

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
| `pnpm test` | API and auth tests on a throwaway SQLite database. Set `TEST_DATABASE_URL=postgres://…` to run them on PostgreSQL; **that database is wiped**. |
| `pnpm lint` / `pnpm typecheck` | ESLint and TypeScript checks |
| `pnpm db:migrate` | Apply pending schema migrations |
| `pnpm db:import-legacy <file> [--replace]` | Import the Python version's SQLite database |
| `pnpm db:backup [file]` | Copy the database in `DATABASE_URL` into a new SQLite file (default `backups/wedding-planner-<date-time>.db`). Read-only on the source. |
| `pnpm db:restore <file> [--yes]` | Replace **all** data (accounts included) with a backup. Without `--yes` it only shows what the backup holds. |
| `pnpm db:postgres` | Start the local PostgreSQL container |

## API

All endpoints are under `/api/v1` and exchange JSON. They require the session
cookie from `POST /api/auth/login` (`{ "username", "password" }`); without it
they answer 401. `POST /api/auth/logout` ends the session and
`GET /api/auth/me` returns the signed-in user. Errors look like
`{ "detail": "…" }`, as in the FastAPI version. List endpoints take `offset`
(default 0) and `limit` (1-1000, default 25).

| Resource | Endpoints |
| --- | --- |
| Guests | `GET/POST /guests`, `GET/PATCH/DELETE /guests/{id}`, `PATCH/DELETE /guests/{id}/partner`, `PATCH /guests/{id}/rsvp`, `GET /guests/by-name/{text}`, `/by-exact-name/{name}`, `/by-type/{type}`, `/by-side/{side}`, `/by-menu-type/{menu}` |
| Tables | `GET/POST /tables`, `GET/PATCH/DELETE /tables/{id}`, `GET /tables/available`, `/tables/available/{id}`, `/tables/occupancy/{id}`, `/tables/guests/{id}` |
| Venues | `GET/POST /venues`, `GET/PATCH/DELETE /venues/{id}` |
| Attire, decor, entertainment, photo + video | `GET/POST /attires`, `/decorations`, `/entertainments`, `/photo-videos`; `GET/PATCH/DELETE …/{id}`; `GET …/by-type/{type}`. Vendors also take `amount_paid` and `due_date` (YYYY-MM-DD). |
| Tasks | `GET/POST /tasks`, `GET/PATCH/DELETE /tasks/{id}` (`title`, `due_date`, `done`, `notes`) |
| Event | `GET /event`, `PUT /event` (`event_date` YYYY-MM-DD, `event_time` HH:MM, `venue_id`; all replaced at once). The location (name, address, map link) is read from the venue, which has a `map_url` (http/https). |
| History | `GET /history` (newest first), `POST /history/{id}/undo` |
| RSVP links | `POST /guests/{id}/rsvp-link` returns the invitation's token. Public, no session: `GET/POST /api/rsvp/{token}` (`{ "status": "yes" \| "no", "menus": { "<guest id>": "vegetarian" } }`); the answer includes the event details |
| Exports | `GET /export/guests`, `GET /export/seating` (CSV) |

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
src/lib/auth/            password hashing, users, sessions
src/lib/client/          browser-side helpers: API client, resource config, expense maths
src/proxy.ts             sends signed-out visitors to /login
scripts/                 migrate, legacy-import and user-management CLIs
tests/                   API tests (Vitest)
```
