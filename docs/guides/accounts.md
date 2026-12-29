# Accounts, roles and signing in

Read this before work on signing in, accounts, members, invitations to plan, or permissions.

- `respond()` in `src/server/http.ts` requires a valid session for every API route; only pass `{ public: true }` for routes that must work signed out (login, sign-up, logout, health).
- `src/proxy.ts` only checks that the session cookie exists (redirect/401). It must not import database code; shared constants live in `src/server/auth/cookie.ts`.
- Passwords: `src/server/auth/password.ts` (scrypt). Never log, return or store plain passwords or session tokens; the `sessions.id` column holds the token's SHA-256.
- Anyone can sign up (`/sign-up`). Such an account has `users.signed_up = 1` and is its person's alone: a wedding's admin may never replace its password or delete it, since anyone can make a wedding and add others to it.
- People get into a wedding through one-time invite links (`src/features/weddings/server/invites.ts`). Only the master account adds anyone by username, replaces a password or lists accounts. Nobody else may learn of an account they share no wedding with, from a list, a name in the history or an error message.
- Tests sign in through `tests/support/accounts.ts`; `tests/support/setup.ts` mocks `next/headers` cookies with an in-memory jar.

Roles, the master account and what is about no wedding in particular are in [database.md](database.md).
