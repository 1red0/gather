# Privacy notice and monitoring

Read this before work that stores, shows, sends or deletes anything about a person, or logs something.

The page at `/privacy` (`src/features/privacy/ui/PrivacyNotice.tsx`, its parts in `ui/notice/`, Romanian text in `src/shared/i18n/ro/privacy.ts`) tells people, as GDPR requires, what the app does with their data. It must always match what the app really does.

- In every task, check whether your change makes it wrong or incomplete. Review the whole notice when a change:
  - stores, shows, exports or shares something new about a person (guests, members, suppliers), or stops doing so;
  - changes who can see data, how long it is kept, or how it is deleted, corrected or exported;
  - adds, drops or moves a service that receives data (hosting, database, file storage, analytics, monitoring, sign-in, email), or changes what is sent to it;
  - adds or changes a cookie or anything else kept in the browser (`tests/app/privacy.test.ts` fails on one the notice doesn't name), or needs the visitor's consent;
  - uses data for a new purpose.
- Update the notice in the same PR, in both languages, and the `UPDATED` date in the component. Say only what the code does; don't promise what isn't built.
- Andrei must read and approve every change to its text before it goes live. Start the PR description with "Privacy notice changed: Andrei has to approve the text", quote the old and new sentences in Romanian and English, and tell him when you hand the PR over. Never merge such a PR, or turn on auto-merge, without his approval of that text.
- When you reviewed it and nothing had to change, say so in one line of the PR description.
- It isn't legal advice: put any legal question the change raises to Andrei instead of deciding it.

## Monitoring

- Monitoring (`src/server/monitoring.ts`) sends requests, queries and errors to Grafana. On the server, log an unexpected error with `reportError()`, not `console.error()`. Never send names, emails, phone numbers, tokens, whole addresses or request bodies; a new fixed part of a URL goes into `src/shared/domain/route-pattern.ts` (`tests/server/monitoring.test.ts` checks it). What happens in browsers goes through `/api/monitoring` (`src/shared/monitoring/browser-reports.ts`); store nothing in the visitor's browser for it.
