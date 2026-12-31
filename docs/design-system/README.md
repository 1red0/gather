# Gather

Gather is a private web app for planning a wedding (or several, each kept apart): guests and their RSVP links, the ceremonies and the reception, seating, vendors, budget and PDF exports. Its look is **one calm palette (green, unless the couple picks another), readable type (nothing under 12px), soft cards, and layouts that turn into single columns, cards and a slide-in menu on phones** (the stylesheet's own opening line).

This system is extracted from the app's code (`src/shared/styles/tokens.css` and the other style sheets listed in `src/app/globals.css`, the components in `src/features/*/ui/` and `src/shared/ui/`, the icons in `src/shared/ui/icons/`, `PlaceIcon.tsx` and `MenuIcon.tsx`, and `src/app/icon.svg`) at `main@905c0f5`. Token names match the app's CSS custom properties where it has them (`--ink`, `--forest`, `--radius-sm`, `--shadow` …); every colour in the app is a token, and `tests/app/colour-tokens.test.ts` fails when a rule or component writes a colour of its own or when the values here and in the stylesheet differ.

## Content fundamentals

- **Romanian first.** The interface is Romanian by default with an RO/EN switch; code holds the English and `src/shared/i18n/ro/` the Romanian. Write UI text in plain, warm Romanian with full diacritics (ă, â, î, ș, ț): "Adaugă invitat", "Încă nu sunt invitați", "Pleci fără să salvezi modificările?".
- **Plain verbs, sentence case.** Buttons start with the verb ("Salvează", "Așază aici", "Descarcă PDF"). One thing has one name everywhere: a guest's answer is "Vin", "Nu vin" or "Fără răspuns". No exclamation marks, no emoji, no jargon.
- **Say what happens next.** Empty states and errors tell the person what to do ("Completează câmpurile marcate cu roșu."), not that something failed.
- **Undo over confirm.** Changes are recorded in the history; a toast offers "Revocă" rather than an "Are you sure?" for most actions. Deleting a guest does ask, in a small dialog with "Șterge definitiv", because they are erased from the history too and can't come back. On the History page the same step is called "Revocă" ("Revert"), and a reverted change "Revocat".
- **Numbers are first-class.** Counts, seats and money use tabular numerals; money is shown in RON or EUR, chosen with the switch in the menu.
- **Eyebrows are uppercase**, short, and name the section ("BUGET", "INVITAȚI").

## Visual foundations

**Colour.** A neutral, warm ground (`paper`) with white cards (`surface`), hairlines in `line`, and deep green text (`ink`, `text`, `muted`). The brand is `forest`, used for the sidebar, the primary button, toasts and one dark total panel per page. `lime` is the signature accent and always carries forest text: the current nav item, count pills, the `+` in primary buttons, the toast mark. `leaf`, `gold` and `coral` are fill-only accents (progress, seats, metric ticks); none of them is a text colour. `danger` is the one red, for errors and overdue items.

Labels and statuses use **soft tints with a matching ink** (`tint-green` + `tint-green-ink`, etc.). The meaning is fixed across the app: rose = bride's side, teal = groom's side, green = family / restaurant, sand = friends, blue = wedding party / city hall / tasks, purple = church / photo, success = paid / accepted, amber = waiting, clay = declined. The words always state the meaning too.

The places of the day each have a colour and a drawing: restaurant green (wine glasses), church purple, city hall blue. The wedding-party table is `table-red`, the parents' table `table-blue`, in the room plan, the seating cards and the PDF alike.

**Palettes.** The couple picks the wedding's colours in Settings: green (the default), blue, red or orange. The choice is saved on the wedding, so everyone sees it, in the app, on RSVP pages and in the PDFs; `data-palette` on `<html>` holds it. In `tokens.json` each palette is two themes: `light` and `dark` are green's, then `blue` / `blue-dark`, `red` / `red-dark` and `orange` / `orange-dark`. Colour names in token names and notes describe green: in the blue palette `forest` is a dusty navy and `lime` a pale sky blue.

- **What a palette changes:** the brand (`forest*`, `link`, `focus-*`, `sidebar*`, `on-forest-*`), the accent (`lime*`, `wash*`, `selected*`, `avatar`), the fills `leaf` and `icon-leaf`, and the neutrals, which carry a hint of the brand (`ink`, `text`, `muted`, `paper`, `soft*`, `line*`, `room-floor`, `room-item*` …).
- **What stays the same in all of them:** everything whose colour is its meaning. `danger*`, `warning*`, every `tint-*`, `sent*` and `replied*`, `menu-*`, `coral`, `gold`, the `table-red` and `table-blue` tables, and `room-clash`, `room-can-seat` and `room-drop`. The app icon stays green too.
- **How they are made:** each token keeps green's luminance and takes the palette's hue in OKLCH, with a little more chroma for the brand, so contrast is the same as in green. Only orange's light brand is lighter than green's, or it would read as brown. A new brand-tinted token needs a value in every palette, made the same way.

**Looks.** The couple also picks how the app is decorated: painted vines with red hearts, numbers drawn as growing plants, both (the default), large heart-shaped leaves, the flowers of their Save the Date, or nothing. `data-look` on `<html>` holds it. Decoration is hand-drawn, stays behind or beside the text and never carries a meaning of its own; see Looks for each one's rules. 

**Lettering and material.** Two more choices of the couple's, each apart from the look and from each other, so any look goes with any of them. *Literele aplicației* (`data-lettering`): how much is in Pinyon Script: nothing (the default), the titles, the headings and the lines under titles too, or all text. Titles and headings in script are `plum`; `plum` is used nowhere else. *Textura aplicației* (`data-material`): smooth (the default, plain `paper` and `surface`) or watercolour, the paper and washes of the couple's save the date painted in the palette's own `leaf` and `lime`. The material never changes a colour's meaning, stays off the menu, dialogs and fields, and leaves every text at 4.5:1 or more (3:1 from 24px) in every palette, light and dark. See Looks.

**Light and dark.** Each palette has a light and a dark theme. The app, the sign-in page and the RSVP page follow the device's setting unless the person picks Light or Dark in Settings or beside the RO / EN switch (System is the default); `data-theme` on `<html>` holds the result. PDFs and printed pages are always light (`src/shared/appearance/palette.ts`). A few tokens share a value in light and part ways in dark, so pick by role:

- **Grounds:** `forest` (buttons, toasts, the total panel), `sidebar` (sidebar, phone top bar) and `danger-fill` (error toast) always carry `on-forest*` text.
- **Text, lines and icons** on `paper`, `surface` or `soft`: `forest-ink`, `link` (links), `focus-ring` (focus outline) and `danger`. Never use `forest` for these: in dark it disappears into the surface.
- **White:** `surface` for a white ground, `on-forest` for white text.
- `lime` stays the same in light and dark and always carries `forest` text; a table a guest is dragged onto uses `room-drop`.
- Browser controls (checkboxes, date pickers, scrollbars) and the browser's own bars go dark too, through `color-scheme` and the theme colour set in `src/shared/appearance/theme.ts` (`sidebar` in each theme).
- For a lighter shade or a shadow, mix a token in the stylesheet: `color-mix(in srgb, var(--shade) 5%, transparent)`.

**Type.** Two system families, no web fonts in the app (the guests' invitations have two of their own, see Invitations; calligraphic letters, when the couple picks them, borrow one, Pinyon Script, for titles): a **serif display** (`font-display`: Georgia) at weight 400 for titles, names and every big number, and the **system sans** (`font-body`) for everything else. Body is 15px/1.45; the house bold is 650. Display sizes step 40 / 38 / 34 / 30 / 28 / 24 / 21 / 19. Nothing is smaller than 12px. All of these are at the browser's usual text size: the style sheets write them in `rem` (15px is `0.9375rem`), so text grows for people who chose a larger one, and small text has two sizes of its own, `--text-small` (13px) and `--text-tiny` (12px), both 14px on phones. Where much larger text leaves too little room, things go under each other (`little-room.css`). Fields use 16px on phones so iOS doesn't zoom.

**Shape and depth.** Corners: `radius-sm` (7px) for controls, `radius` (10px) for cards, `radius-dialog` (14px), `radius-card` (16px) for the sign-in and RSVP cards, `radius-pill` for badges and chips. Cards are white with a `line` border and the very soft two-layer `shadow`; hover lifts to `shadow-lift`. No gradients except the faint radial wash behind the sign-in and RSVP pages and the loading shimmer.

**Layout.** A 252px forest sidebar and a content column that fills the rest of the screen, however wide, with 44px 40px padding. Panels, tables and lists take its whole width, never one of their own; on wide screens more goes side by side instead (from 1600px a member's permissions, from 1700 the dashboard's tables, from 2100 all the looks in Settings and all the invitations on the Invitation page; the two-card pickers keep half that width). Breakpoints: `bp-menu` 1180 (slide-in menu), `bp-tablet` 1080, `bp-cards` 900 (table rows become labelled cards), `bp-tabbar` 860 (bottom tab bar), `bp-phone` 640 (single column, sheet dialogs), `bp-small` 380. Touch targets are at least 40–44px on phones.

**Motion.** Calm and quick, explaining what happened: pages and list items rise 8px in (240–320ms, staggered 40ms), dialogs grow from the centre (slide up as sheets on phones), bars grow from the left (or leaves open one after the other, see Looks), taken seats pop, toasts slide in with a soft spring. Durations `--fast` 140ms and `--medium` 240ms; easing `cubic-bezier(.2,.8,.2,1)` and a spring `cubic-bezier(.34,1.4,.5,1)`. The guests' invitations are the one place with a longer performance, up to about six seconds, played once. Only the loading shimmer loops, and **all motion stops under `prefers-reduced-motion`**.

**Focus.** A 2px `focus-ring` outline offset 2px everywhere; on forest grounds (sidebar, toasts, action bar, total panel) it switches to `lime`. A field has the same outline closer (offset 1px) and a `line-focus` border. A field's own border is `--field-line`, at least 3:1 on a card (`line-focus` in light, `line-strong` in dark), so that an empty one is seen. Focus is never lost: after a save it is back on the button that opened the form, and after a delete on the next row.

## Iconography

Line drawings on a 24px grid, stroke 1.7 (1.6–1.8 in badges), round caps and joins, no fills, drawn in `currentColor`. 18px in navigation, 16px in buttons and actions, 14px inside badges, 20px for menu choices. A page's title starts with the same icon its menu link has, in `forest-ink` at 0.76 of the title's size (29px, 23px on phones) and level with its first line; with calligraphic letters it is `plum` at 0.6, beside the script (`PageTitle.tsx`, which takes the icon from the menu). A panel's title, and a group's in Settings, has one too, quieter: `icon-leaf` at 0.84 of the title's size (`PanelTitle` in the same file). The set covers navigation (dashboard, guests, seating, expenses, history, settings …), budget categories (venues, attire, decor, photo …), other-expense items (rings, invitations, transport …), decor items, the three places (restaurant, church, city hall) the kinds of guest, the answers (yes, no, waiting) and the two menus (standard drumstick, vegetarian leaves). See the **Icons** asset group; the files are stroked in `forest` so they show as images. In code they are `<symbol>`s referenced with `<use>`.

An icon has to help someone find or recognise something; it is never there to fill space. So:

- **One per thing:** a title, a number, a row or a badge has at most one, before its text. The text always says the same; icons are hidden from screen readers.
- **Never twice for one thing:** where a row already has its place's coloured disc or its category's drawing, its badge and its small text have none.
- **People:** each name in the guest list starts with the person drawing, the same for everyone; what is said under the name lines up with the name.
- **Not on every row of a long table of amounts**, on form labels, on hints or in empty cells.
- **The same drawing for the same meaning everywhere:** a check for yes or paid, a clock for what is still waited for, the drumstick and the leaves for menus.
- Beside plain text they are 16px in `icon-leaf`; in a badge or a button they take its text colour. On phones they keep their size and stay on the first line, and nothing may get wider than the screen because of one.

## Brand mark

The app icon is a forest rounded square with two interlocking rings, the left one `gold`, the right one `lime`, and a small gold four-point spark above. In the interface the brand is a lime disc holding a serif "G" next to the wordmark **gather.**, lowercase, in the display serif, with the full stop in `gold`. Each look but the plain one draws its own mark in the disc's place (see Looks). There is no separate logo file for the wordmark; set it in type.

**The installed app** has the same icon (`public/app-icons/`: 192 and 512 px, and a 512 px one whose ground reaches the edges, which Android cuts to its own shape). Its opening screen is the icon's forest. **The offline page** (`src/features/planner/server/service-worker.ts`) is the brand on the `sidebar` ground of the wedding's palette, light or dark: the disc and the wordmark, a serif title, one sentence in white and one `lime` button with `forest` text. It loads nothing, so it uses the plain letters and no decorations.

**Link previews** (what a chat app shows for a link) are two pictures, 1200x630 on `paper`, with the invitations' painted flowers, leaves and hearts in the top-left and bottom-right corners and the words in the middle, clear of them. The app's (`public/link-preview.jpg`) has the icon, the wordmark and "Planificator de nuntă" in `muted` ("Wedding planner" in `link-preview-en.jpg`, for the English home page); the one for guests' RSVP links (`public/link-preview-invitation.jpg`) says "Invitație la nuntă" in Pinyon Script, `plum`, and "Vă așteptăm răspunsul" under it. They are the same for every wedding and palette, and never hold a name.

## Accessibility notes

Every text and status pair reaches WCAG AA (4.5:1) in every palette, light and dark; `tests/app/colour-tokens.test.ts` checks them. In dark the lowest are `faint` on `soft` (4.6:1), `muted` on `selected-strong` (4.7:1) and `table-red` on its table top (5.1:1).

In light (green's values; the other palettes match them to within a tenth or so, except orange's brand, which is lighter):

- `muted` (#5d6a61): 5.2:1 on `paper` and `soft`, 5.7:1 on `surface`, 5:1 on `soft-strong` tags. Use it for hints, footnotes, notes in cards and anything else a person must read.
- `eyebrow` (#816a55): 4.7:1 on `paper`, 4.6:1 on `soft`, 5.1:1 on `surface`.
- `tint-neutral-ink` (#6f6c68) on `tint-neutral`: 4.6:1.
- `faint` (#667369): 5:1 on `surface`, 4.5:1 on `soft`. The quietest text, for placeholders, disabled text, done rows and the search shortcut key only; hints and footnotes use `muted`.
- `tint-olive-ink` (#6c694a) on `tint-olive`: 5:1. The wedding-party table number, `table-red` (#b83d2d) on `table-red-soft`: 4.6:1.
- `leaf` (3.5:1 on `surface`, 3.1:1 on a `soft-strong` track) and `coral` (3.7:1) are fills, never text. The count on a full table is `tint-green-ink`.

## Using this system

- Load the compiled tokens, then `components/bundle.css`. The components are **static renditions**: plain HTML using the app's own class names (`.button-primary`, `.metric-card`, `.records-table` …), styled by `bundle.css`. There is no JS bundle; the app's React components are tied to its API and data, so build behaviour yourself.
- Font families are `var(--font-display)` and `var(--font-body)` (the app calls them `--display` and `--body`). Both are system fonts; nothing to load.
- Every colour on a screen should come from a token; if you need a new status, add a `tint-*` and `tint-*-ink` pair at 4.5:1 or better, with a light and a dark value, here and in `tokens.css` and `dark.css` (`src/shared/styles/`); statuses are the same in every palette.

## Not synced

- **Fonts:** none to copy. The UI uses system fonts; Pinyon Script and Square Peg (`src/shared/appearance/invitation-art/`, SIL Open Font License) are only for the guests' invitations and, the first, for titles in calligraphic letters, in the app and in the PDFs (`public/fonts/PinyonScript.ttf`); the DejaVu Sans files in `public/fonts/` are only embedded in the PDF exports and are not part of the screen design.
- **Values not tokenised:** the motion values (durations, easings, keyframes), which this format has no family for; they are described above and kept literally in `bundle.css`.
- **Components:** hand-written static previews from the app's style sheets and the components named in each README; not built from the React code. Not included: the room plan (SVG editor), combobox, history list, RSVP page, filter panel, skeleton loaders, tab bar and mobile bar (described under Sidebar).
