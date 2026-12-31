# Design

Read this before you add or change anything people see. [The design system](../design-system/README.md) says how things look, [screens.md](screens.md) how a screen loads, saves and undoes, [translations.md](translations.md) how it speaks. This guide says how to put a screen together.

Marked †: a token or part that doesn't exist yet. Whoever needs it first adds it, to `src/shared/styles/tokens.css` and `docs/design-system/tokens.json` together, and takes the mark away here.

## Before you start

- Open the page you will change at 1440 and 393 px, light and dark, and the page most like it. Copy how that one is built.
- Say in one sentence what people come to this page to do. That thing gets the main button and the top of the page.
- Look in `src/shared/ui/` for the part. A look that exists is reused; a new part goes there once a second screen needs it.
- A new page needs a place in the menu: see first if it can be part of an existing one. A number or a list lives on one page; the first page shows one line of it with a link.

## A page, from top to bottom

1. **Heading:** small line, title with the menu's icon (`PageTitle`), one sentence. At most three controls, the main one last, on the title's line. The browser's tab has the same title.
2. **Toolbar**, only over a list of more than six: search, filters, sorting, count.
3. **What people came for.** Never explanations, downloads or totals before it.
4. **Details**, in panels (`PanelHeading`, `FoldingPanel`).

- One filled `button-primary` in view. Links that leave the app are text links.
- Pages fill the screen. From 1600 px put more side by side instead of stretching: a row's name and its action stay within 900 px.
- When rows go in two columns, headings between them get `grid-column: 1 / -1`. Look at 820 px too.
- Every page has its loading, empty, failed, view-only and very long state. Look at each one.

## Phones come first

- The heading is one row: title at the left, one ⋯ (`MoreActions`) at the right. Adding is always the round `button-add`; no other row of buttons.
- The first guest, day or payment starts above 240 px on a 393 x 659 screen.
- A folded row is at most 100 px high. A tap anywhere on it opens it, and "Șterge" stands only inside.
- What you tap is at least 44 x 44 px, links in cards too.
- Nothing fixed covers a button, an answer or an amount. Look at the top, at 400 px and at the end. A message stands above the + and the bars.
- Back returns to the same place in the list.
- A field for a name has `autoCapitalize="words"`, one about somebody else `autoComplete="off"`, and each an `enterKeyHint`.
- A select shows its whole value, or becomes a button that opens a sheet.
- The buttons of a form stay in view at 393 x 380 and 734 x 343.

## Which part to use

| For | Use |
| --- | --- |
| the thing the page is for | `.button-primary`, one |
| other actions | `.button-secondary`; in a phone's heading `MoreActions` |
| Cancel | `.button-quiet` |
| an action on every row | `.action-button`, named for its row: `Editează: Ana Pop` |
| choosing one of a few | `RadioGroup` with `.segmented`, or `.filter-chips` over a list |
| a small form | `SmallDialog` with `DialogField` and `DialogActions` |
| a record's form | `RecordEditor` |
| something that can't be undone | `ConfirmDialog`; everything else is done at once, with `useUndoChange` |
| a kind or a state | a badge with its fixed `tint-*`, always with its word |
| one number | `MetricCard` |
| nothing here yet | `.empty-state` for a page, `.panel-empty` in a panel, no second add button |

## Windows

- A new window is a `SmallDialog` or a `RecordEditor`, not a `<dialog>` of its own, and is drawn at the end of `<body>` (`createPortal`), never inside the row that opens it.
- It opens on Cancel when it asks, on the first field of a form on a computer, otherwise on its title; not on the ×.
- On phones it is a sheet fixed to the bottom, full width, its buttons in view.
- A list that opens from a field stays inside the window: its first match can be tapped.
- A form asks first who, what and how much. What fewer than one in five fill in goes in a fold. A default is the commonest true answer.
- A status such as "Trimis" changes when the person did it, never because a window opened.

## Space, corners, heights

- Space is 2, 4, 8, 12, 16, 20, 24, 32 or 40 px (`--space-*`†). Text starts 24 px inside a panel, 16 in a card or a phone's panel, 12 in a table's cell.
- Corners are `--radius-sm` for controls, `--radius` for cards, and 14 px for windows, 16 for the sign-in and RSVP cards, 999 for pills (`--radius-dialog`†, `--radius-card`†, `--radius-pill`†).
- Controls beside each other have one height: 42 px in a toolbar, 44 in a form and everywhere on phones (`--control`†, `--control-touch`†).

## Letters and numbers

- Serif at weight 400: 38 page title, 28 big number, 24 panel or window, 19 inside a panel; on phones 30, 24, 21, 19. Everything else is sans, 400, 600 or 650, never `bolder`.
- Small text is `--text-small` or `--text-tiny`, never a bare `<small>`. All sizes are in `rem`.
- Money and counts stand at the right with `tabular-nums` (`.amount-cell`), heading included. In a card a number is at least 1.5 times its label. "Masa 2", a phone number and "6.954,22 RON" never break.
- Calligraphic letters come only from `src/shared/appearance/lettering.css`: at least 18 px, never in tables, labels or tags, and neighbours of one kind share their letters.

## Colour, icons, decoration

- Only tokens. A colour means something or it goes: `danger` and `coral` for a problem, never the brand's colour for "good".
- What is chosen shows by an edge, a mark or a weight too, not only by its ground: high-contrast modes take grounds and shadows away.
- One icon at most per thing, checked at 16 px: right without its label, and different in outline from its neighbour.
- Plants and flowers keep 8 px from every button, field and text. A new kind of card is added to the painted ones in `src/shared/appearance/plants/watercolour.css`.

## Movement

- Move what changes, not what arrives. What opens, closes or changes place takes 200 to 360 ms with `--ease`; a page's entrance plays once, not after search, filter or Back.
- Durations are `--fast` and `--medium`; `--press`† (80 ms) and `--slow`† (360 ms) are the only others. The invitations have their own.
- Everything pressable has an `:active` look, and each `:hover` is inside `@media (hover: hover)`.
- A control shows its new value at once and goes back only if saving fails.
- Nothing is shown before it is known: keep its room with a skeleton of the same size, never "0" or another palette. With less motion nothing is missing, it only doesn't move.

## What leaves the app

- A PDF or a file says whose wedding it is and for which day, and keeps one order: guests by family name.
- Nothing guessed is printed as if it was chosen: a table without a place says so.
- Look at the PDF itself, and at the page printed from the browser, when a list or a panel changes.

## Decided by Andrei

Don't ask again and don't undo these (31 December 2026):

- Phones matter most, and everything has to be impeccable, down to one pixel.
- Guests' pages stay light, like the invitation, also on a phone set to dark.
- The rings are the logo on every page before signing in; inside, each look keeps its own.
- Suppliers get one page, Furnizori. The first page is called Acasă and stays within about three phone screens.
- A thing to do is a "lucru de făcut", never a "sarcină".
- The palette Portocaliu is called Teracotă and keeps its colours.

## Style sheets

- A rule names a class, or has `>` before a bare element: `.list > li > button`, never `.list button`.
- Screen widths are 1180, 1080, 900, 860, 640 and 380 px, and 1600 or more for wide screens. No others.

## Before you say it's done

Look, with your own eyes, at pictures of: 1440, 820, 393 and 320 px; dark; doubled text at 1280 and 320 px; `forced-colors`; every window, from each place that opens it; the longest Romanian name; nothing in it; view only; the keyboard alone. Put 1440 and 393 px, before and after, in the PR. Bring `docs/design-system/` level, and take the pictures in `public/home` again if a page shown there changed.
