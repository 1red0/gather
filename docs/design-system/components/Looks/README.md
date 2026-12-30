# Looks

What decorates the app: plants, vines and hearts. The couple picks one in Settings, under "Stilul aplicației"; it is saved on the wedding, applies at once for everyone and can be undone. `data-look` on `<html>` holds it. The guests' invitation has its own drawing and doesn't follow it. Visitors can try the looks, the letterings and the materials on the public home page (see Home).

| Look | Pages | Numbers | Sign-in | Empty page |
| --- | --- | --- | --- | --- |
| **Lujeri și numere care cresc** (`vine-numbers`, the default) | the painted vine with red hearts between the menu and the page, a branch over the page's top, a heart on the current menu link | plants | a vine around the card's left side | a sprig |
| **Lujeri** (`vine`) | the same | bars and dots | the same | the same |
| **Frunze în formă de inimă** (`leaves`) | very large pale leaves behind the title, fainter ones in the menu | bars; a small leaf in the card's accent | large leaves in two corners | three leaves on a stem |
| **Numere care cresc** (`numbers`) | none | plants; a small sprig on each card | flowers growing from the card's top | a seedling in a pot |
| **Save the Date** (`save-the-date`) | flowers and hearts in the top corner | bars; a flower or heart on each card | flowers on two corners | a row of flowers |
| **Simplu** (`plain`) | none | bars and dots | none | the "+" disc |

- **Numbers as plants:** a table is a stem with one leaf per seat, painted when taken, a dashed outline when free, filled `coral` when over, with a heart at the end once it is full; the share of yes answers is a wreath that closes at 100%, with the number in its middle; a cost is a stem as long as its share of the largest, ending in a flower, and a cost of zero grows nothing. The number itself always stands beside them in words.
- **The drawings** are the invitations' own leaves, blooms and heart (`src/shared/appearance/invitation-art/`), and one heart-shaped leaf with its veins, drawn in `leaf` mixed into the ground it lies on, so it follows the palette. The painted ones keep their colours in every palette and in dark. Stems use `text`.
- **Never in the way:** decoration is `aria-hidden`, takes no taps, stands behind or beside the text and never makes a page scroll sideways. On phones there is one small branch, leaf or bunch in the top right corner.
- **The brand's mark** follows the look, in the menu, on the phone's bar and on the pages open to everyone: a wreath around a heart (`vine-numbers`), a sprig of vine with a heart (`vine`), the heart-shaped leaf (`leaves`), a seedling in a pot (`numbers`), a flower (`save-the-date`), and the disc with the "G" in `plain`. Each is one flat shape, 34px (30px on phones and short screens), in `lime` on the `sidebar` and in `forest-ink` on light pages, so it follows the palette.
- **Motion:** numbers grow in once, 420ms with the house spring, leaf after leaf; the rest is simply there. Nothing moves under `prefers-reduced-motion`, and nothing of it is printed from the screen; the PDFs have their own (below).
- **In the PDFs** (seating, budget, children, guest list) the first page has the look beside its title and the other pages a small piece in the top margin: the vine's branch, large pale leaves, or the flowers. "Numere care cresc" has three pots beside the title and flowers growing from the lower edge of every page. Except with the vines, each number box has a small leaf, sprig or flower beside its number. Decoration only takes room the content leaves free, so every look has the same page breaks, and it is never behind a table or a list. "Simplu" gives a plain PDF. Always in light colours, on plain paper whatever the material.
- **The picker** is six cards, three in a row (two on phones): a 104px picture on `paper` made of the look's own pieces, its name under it, and the chosen one outlined in `forest-ink` on `selected`, like the palette picker.
- A screen uses `Look.tsx` (`EmptyArt`, `NumberArt`, `TableFill`, `TableSeats`, `CostShare`, `YesShare`) and never asks which look it is.

## Lettering: "Literele aplicației"

How much of the app is in calligraphic letters (Pinyon Script), with any look. `data-lettering` on `<html>` holds it; a look never changes it.

| Lettering | In script |
| --- | --- |
| **Litere simple** (`simple`, the default) | Nothing: titles in `font-display` and `ink`, with their eyebrow |
| **Titluri caligrafice** (`script`) | The page's title (58px, 46px on phones, 40px up to 380px), the sign-in card's and an empty page's (46px, 40px on phones), in `plum`, and the PDFs' titles; the page's icon in `plum` at 0.6 of the title. No eyebrows above titles. Panel titles and large numbers stay in `font-display`, in `plum` |
| **Mai mult text caligrafic** (`script-more`) | Also every heading, the app's name and a table's name, in `plum`, and the line under a title (18px). Figures, labels, buttons, tables and the menu stay plain |
| **Tot textul caligrafic** (`script-all`) | Everything but figures and signs, buttons, fields and amounts in tables, which stay plain so they can be read at a glance |

Small text in script (`src/shared/appearance/lettering.css`) must stay readable:

- **Size:** letters are enlarged to 142% and, in "Mai mult text caligrafic", figures to 112%, so a font size keeps the height it has in the app's own letters. Never set script smaller than 12px before that.
- **Strokes:** a 0.3px outline thickens the thin lines, 0.55px where the app's letters are bold; no browser-made bold. `muted` text becomes `text`.
- **Never in capitals** and never letter-spaced: eyebrows and table heads take normal case.
- **Always plain:** emails, passwords, usernames being typed at sign-in and links to copy, the RO/EN and RON/EUR switches, signs that are buttons (×), the room plan, the privacy notice, guests' pages and the PDFs' text below the title.

## Material: "Textura aplicației"

What pages and cards look made of, with any look and lettering. `data-material` on `<html>` holds it. On screens only, never printed or in the PDFs.

| Material | Page | Cards |
| --- | --- | --- |
| **Netedă** (`smooth`, the default) | `paper` | `surface` |
| **Acuarelă** (`watercolour`) | `paper` with a fine paper grain and the save the date's washes around its edges, painted from `leaf` to `lime` at half strength | `surface` with the same grain, `leaf` at 9% in the top right corner and `lime` at 16% in the bottom left |

- It follows the palette and the theme, so the colour scheme stays the couple's.
- **Text first:** the menu, the total panel, dialogs, fields, tables' heads and coloured notices stay plain. Every text keeps 4.5:1 (3:1 from 24px), measured on the darkest and lightest points under it in all four palettes, light and dark. Measure again before making the paint stronger.
- Both pickers have the look picker's cards two in a row (`.look-picker.is-pair`): a title, a heading and a line of text in each lettering, a small card on a page in each material.

Source: `src/shared/appearance/Look.tsx`, `PageVines.tsx`, `CardVines.tsx`, `GrowingNumbers.tsx`, `AnswerWreath.tsx`, `LaidFlowers.tsx`, `HeartLeaves.tsx`, `LookPicker.tsx`, `StylePickers.tsx`, `plants.css`, `lettering.css`, `look-marks/`, `material-art/`, `src/shared/appearance/plant-shapes.ts`; for the PDFs `src/shared/pdf/art/`.
