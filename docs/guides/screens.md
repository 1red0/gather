# Screens: loading, saving, undo, style

Read this before work on any screen or style sheet.

There is one way to do each, and ESLint refuses the others.

- **Load** with `useLoaded(address or function)`: it gives `data`, `error` and `reload`. While `data` is null show `<Loading error={error} onRetry={reload} />`, which is the grey shapes or why it failed with "Try again". Something the page works without goes through `useErrorToast(error)`. A function given to it stays the same between renders.
- **Do** what a form or dialog does with `useAction()` (`busy`, `error` for `<ErrorMessage>`, `run(work, otherwise)`), and what a button on a page does with `useToastAction()`, which says the failure in a toast. A dialog with one form uses `useSaving()`. No `try`/`catch` around an API call just to show its error.
- **Undo** with `useUndoChange(reload)` for a change in the history (`change_id`, or `findChangeEntry()`), or `useUndoToast()` when putting it back takes something else.
- **Say why** something failed with `errorText(error, otherwise)`; tell one refusal from the others with `failedWith(error, code)`.
- **Without internet** `errorText()` says so by itself: `useAction()` adds that nothing is lost, and `useLoaded()` loads again when the connection is back. Call the server with `api()`, or with `reach()` (`src/shared/client/connection.ts`) where that doesn't fit, never with `fetch` directly.
- **Coming back to the page** `useFreshLoaded()`, which is `useLoaded()` for what others may change, loads again: every list and page uses it. It waits while a dialog is open or something isn't saved. Something picked or typed outside a dialog says so with `useUnsaved(changed)`, or `useUnsavedWarning(changed)`, which also asks before the page is left.
- **When the session ends** `api()` waits while the person signs in again on the same page (`SignInAgain`), then sends the request once more. A screen has nothing to do for it.
- **Leave** for a page that starts afresh (another session or wedding) with `await leaveFor(path)`; the button stays busy until the browser has gone.
- **A PDF** is a `<PdfButton make={…}>`.

## Design system

The app's look is defined by the "Gather" design system, kept in Claude as a Design System artifact (https://claude.ai/artifact/Xec5scvW7Ye6WGXc4Qj9mT) and mirrored file for file in `docs/design-system/`. The two must stay in sync; `docs/design-system-sync.md` says how.

- Read `docs/design-system/README.md` before any UI work (screens, components, styles, icons, PDFs that copy the screen look), then the README of each component you touch in `docs/design-system/components/`. Follow it: colours, type, radii, shadows and spacing come from its tokens (`tokens.json`, named like the CSS custom properties in `src/shared/styles/tokens.css`), statuses use the fixed `tint-*` meanings, text follows its content rules, motion stops under `prefers-reduced-motion`.
- Never write a colour outside `src/shared/styles/tokens.css`, `dark.css` and the two palette files next to them (PDFs and the theme colour read `src/shared/appearance/palette.ts`). A new colour token needs its light and dark values both there (`tokens.css` and `dark.css`) and in `tokens.json`; `tests/app/colour-tokens.test.ts` checks this. `forest`, `sidebar` and `danger-fill` are grounds only: for text, lines and icons on cards use `forest-ink`, `link` or `danger`.
- Don't invent a new colour, size or pattern when the system has one. When the work truly needs something new (a token, a status tint, a component, an icon) or changes an existing one, add or change it in the design system in the same PR: update `docs/design-system/` (the README, `tokens.json`, the component's README and `preview.html`, `components/bundle.css`) so it describes the app as it will be after the merge.
- Then bring the Claude artifact level with the repo, as `docs/design-system-sync.md` describes. If you can't reach the artifact from your session, say so in the PR description and list the files Andrei has to bring over.
- If the artifact has changed and the repo hasn't (someone edited it in Claude), sync the artifact into the repo first, in its own PR or as the first commit of yours, before building on it.
- Changes only under `docs/` go on a `quiet/` branch with a `docs:` title; a PR that changes app files and the design system together uses the app change's branch and type.

## Phones

Many people use the app on an iPhone, in Safari or in Chrome. Check every change at 390 px wide, and on wide screens (1920 and 2560 px).

- Copy with `CopyButton` or `copyText()`, never with `navigator.clipboard` directly: Chrome on iPhone holds that call back until the tap has passed.
- A file picker's real input lies unseen over its button (`.file-button`). A hidden input opened with `.click()` loses taps.
- Popups are a native `<dialog>` with `useModalDialog()`; the page behind doesn't scroll then, and Back closes the popup (`src/shared/client/back-button.ts`). A page with a form of its own warns with `useUnsavedWarning(changed)`.
- A list starts in the upper third of the screen: a heading's buttons go in `MoreActions`, but for the one that adds (`button-add`), and long details in a `FoldingPanel`. `useCards()` says when lists are cards.
- Bars fixed at the bottom stay above the tab bar: `bottom: calc(var(--tab-bar) + …)`. Inputs are 16 px on phones, or iPhones zoom in.
- An animation that ends with a `transform` breaks fixed bars inside it: use `animation-fill-mode: backwards`.
- Text in an SVG smaller than one unit is drawn badly by Safari: the room plan writes through `PlanText`. A drag on an SVG needs a `touchstart` listener with `passive: false`.
- A busy button keeps its size: the spinner takes the icon's place.
- Every table sorts by one column with `useSort()` and `SortHeader`, and with `PhoneSort` on phones.

## Text and room

- Write every font size in `rem`, or with `--text-small` and `--text-tiny`, never in `px` (`tests/app/text-sizes.test.ts` checks it): the text follows the size people chose in their browser. The room plan's drawing and the small samples of the looks are pictures and keep theirs.
- Check a screen at 200% text and 320 px wide, and in a window 400 px tall. What doesn't fit there goes under each other or stops being fixed in `src/shared/styles/little-room.css`.

## Accessible

- Focus is never lost. `useModalDialog()` gives it back to what opened the dialog, and a list whose rows can go away has `useFocusInList(list)`. Don't put `disabled` on a control while it saves: use `aria-busy` and ignore a second press.
- A choice between a few buttons is a `RadioGroup`: one stop for Tab, and the arrows choose.
- A button that every row has says whose it is: `Editează: Ana Pop`.
- A question starts on Cancel (`QuestionDialog`), and its text is read out with it.

- `e2e/accessibility.spec.ts` checks every page against WCAG 2.1 AA with axe, on a computer and on a phone. Add a new page to its list.
- What someone sees written on a link or button is in its name too: add words with `visually-hidden` instead of replacing them with an `aria-label`.
