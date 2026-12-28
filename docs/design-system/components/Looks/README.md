# Looks

What decorates the app: plants, vines and hearts. The couple picks one in Settings, under "Decorul aplicației"; it is saved on the wedding, applies at once for everyone and can be undone. `data-look` on `<html>` holds it. The guests' invitation has its own drawing and doesn't follow it.

| Look | Pages | Numbers | Sign-in | Empty page |
| --- | --- | --- | --- | --- |
| **Lujeri și numere care cresc** (`vine-numbers`, the default) | the painted vine with red hearts between the menu and the page, a branch over the page's top, a heart on the current menu link | plants | a vine around the card's left side | a sprig |
| **Lujeri** (`vine`) | the same | bars and dots | the same | the same |
| **Frunze în formă de inimă** (`leaves`) | very large pale leaves behind the title, fainter ones in the menu, the brand mark as a leaf | bars; a small leaf in the card's accent | large leaves in two corners | three leaves on a stem |
| **Numere care cresc** (`numbers`) | none | plants; a small sprig on each card | flowers growing from the card's top | a seedling in a pot |
| **Save the Date** (`save-the-date`) | watercolour paper (light only), titles in Pinyon Script and `plum` (their icon too), no eyebrows, flowers in the top corner | bars, large numbers in `plum`; a flower or heart on each card | flowers on two corners | a row of flowers |
| **Simplu** (`plain`) | none | bars and dots | none | the "+" disc |

- **Numbers as plants:** a table is a stem with one leaf per seat, painted when taken, a dashed outline when free, filled `coral` when over, with a heart at the end once it is full; the share of yes answers is a wreath that closes at 100%, with the number in its middle; a cost is a stem as long as its share of the largest, ending in a flower, and a cost of zero grows nothing. The number itself always stands beside them in words.
- **The drawings** are the invitations' own leaves, blooms and heart (`src/components/invitation-art/`), and one heart-shaped leaf with its veins, drawn in `leaf` mixed into the ground it lies on, so it follows the palette. The painted ones keep their colours in every palette and in dark. Stems use `text`.
- **Never in the way:** decoration is `aria-hidden`, takes no taps, stands behind or beside the text and never makes a page scroll sideways. On phones there is one small branch, leaf or bunch in the top right corner.
- **Motion:** numbers grow in once, 420ms with the house spring, leaf after leaf; the rest is simply there. Nothing moves under `prefers-reduced-motion`, and nothing of it is printed from the screen; the PDFs have their own (below).
- **In the PDFs** (seating, budget, children) the first page has the look beside its title and the other pages a small piece in the top margin: the vine's branch, large pale leaves, or the flowers with titles in Pinyon Script and `plum` and no eyebrows. "Numere care cresc" has three pots beside the title and flowers growing from the lower edge of every page. Except with the vines, each number box has a small leaf, sprig or flower beside its number. Decoration only takes room the content leaves free, so every look has the same page breaks, and it is never behind a table or a list. "Simplu" gives a plain PDF. Always in light colours.
- **The picker** is six cards, three in a row (two on phones): a 104px picture on `paper` made of the look's own pieces, its name under it, and the chosen one outlined in `forest-ink` on `selected`, like the palette picker.
- A screen uses `Look.tsx` (`EmptyArt`, `NumberArt`, `TableFill`, `TableSeats`, `CostShare`, `YesShare`) and never asks which look it is.

Source: `src/components/Look.tsx`, `Plants.tsx`, `HeartLeaves.tsx`, `LookPicker.tsx`, `plants.css`, `src/lib/client/plants.ts`; for the PDFs `src/lib/client/pdf-look.ts` and `pdf-art.ts`.
