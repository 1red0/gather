# Search engines and link previews

Read this before adding, moving or changing a page, a public text or a picture.

Strict rules, for every task that adds, moves or changes a page, a public text or a picture. `src/shared/site.ts` holds what they need, README.md ("Search engines and link previews") says how it works, and `tests/app/seo.test.ts` and `e2e/seo.spec.ts` enforce what can be checked. Never loosen those tests to get a page through.

**Private stays private.** This comes before being found.

- Every page is `noindex` by default (the root layout). Only `searchablePage()` opens one, and only a page that is open to everyone and holds nothing about a person, a wedding or an account. Opening another page to search engines is Andrei's decision: ask him first.
- RSVP links, invite links and the API send `X-Robots-Tag: noindex, nofollow` (`next.config.ts`) besides the page's own tag. A new kind of private link gets both, in the same PR, before it is ever sent to anyone.
- Never list a private address in `robots.ts` to "hide" it: a search engine that can't open a page doesn't see its `noindex`, and may still list the address. Never put one in the sitemap, a canonical address or a public page.
- Titles, descriptions, preview pictures and their addresses never hold a name, a date, a place, a token or anything else from the database: chat apps and robots read them without signing in. So no `generateMetadata()` on a private link's page.

**Every page search engines may list** (`SEARCHABLE_PAGES`):

- exports `searchablePage(path, { title, description })`, is let through signed out by `src/proxy.ts`, and is in the sitemap (which reads the same list);
- has a title of its own, up to 60 characters, that says what the page is and names the app; and a description of its own, 70 to 160 characters, that says what the visitor gets. Both in the page's language (Romanian, with full diacritics, for every page but `/en`), by the design system's content rules;
- has one canonical address, without a query: `?next=…` and the like are never pages of their own;
- has exactly one `<h1>`, headings in order, `alt` text on every picture that means something, and links that are real `<a href>` whose text says where they go;
- has its text in the HTML the server sends, not only after the script runs or after a call to the API;
- if it exists in more than one language, has an address for each and names them all, itself included (`languagesOf()`); its text comes from `translator(lang)`, never from `t()`, which is Romanian on the server;
- stays fast: no new font, script or large picture on it without a reason in the PR, sizes set on pictures so nothing jumps.

**The home page and the demo** (`/`, `/en`, `/demo`) show invented data only: never a real couple, guest, vendor or picture of one, Andrei's own wedding included. The demo is the app's real screens with `src/features/demo/model/demo.ts` answering for the API in the visitor's browser.

- A new or changed API call that a planner page makes needs its answer there, and a new planner page a folder in `src/app/demo/`; `tests/demo/answers.test.ts` compares the fields with the server's. What can't work without an account says so.
- Link between planner pages with `PlannerLink`, which stays inside the demo.
- When a screen shown on the home page changes its look, take its pictures again with `pnpm home:pictures`. When a feature is added or dropped, check what the home page says about it.

**Links people send.** A public page that people share has a preview made with `linkPreview()`. Pictures are 1200x630, under 300 KB, in `public/`, and excluded in the matcher of `src/proxy.ts`, like `robots.txt` and `sitemap.xml`.

**Honest text only.** Say only what the app does today. No invented numbers, reviews, awards, prices or "free" that Andrei hasn't stated; no hidden text, keyword lists, pages made only for robots, text that differs between robots and people, or instructions aimed at AI assistants. Structured data (schema.org) only for what is visible on that page.

**Addresses** come from `SITE_URL`, never written out in code. A public page that moves gets a permanent redirect from its old address in the same PR.

**Before finishing**, look at what the production build really sends, signed out and without JavaScript (`curl -s localhost:3000/<page>`): title, description, canonical, robots and preview tags. Check rules of Google's that you rely on in [its documentation](https://developers.google.com/search/docs), not from memory. Say in the PR which public texts changed, old and new, in one line each.
