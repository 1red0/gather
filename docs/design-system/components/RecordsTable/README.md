# RecordsTable

Every resource list: a `list-frame` card holding a table with 44px uppercase 12px headers on `table-head` and 58px rows. The first column is the name in `ink` at 600 (a partner below it in `muted`); actions sit right-aligned. Under 900px each row becomes its own card and every cell shows its column name (`data-label`) on the left.

- Guests: a 16px person icon in `icon-leaf` before each name; what is under the name starts below the name, not the icon. Both of a pair say "Vine cu …"; the bride and groom say "Pereche cu …". The bride, the groom and the godparents come first, except in search results and when a column is sorted.
- Pages: the guest list shows 25 at a time. Under it, 40px square buttons: « ‹ (first, previous), the page numbers, › » (next, last), a secondary "Arată toată lista" button at the end, and "1–25 din 62" in `muted` below. The whole list then has only "Arată câte 25 pe pagină" under it. The current page is `lime` with `forest` text. Up to seven pages show every number; more show the first, the last and those around the current one, with "…" between. On phones the buttons are 44px, the numbers get a row of their own and the arrows sit on both sides of the count, with "Arată toată lista" full width under them. No pages when everything fits on one. Search, filters, sorting and the count cover the whole list, and another page starts from the top of the list.
- Picking several guests ("Alege invitați", secondary, in the toolbar): an 18px box takes the place of the person icon, so nothing moves; the couple and the godparents have none. A picked row is `selected`. The bar is `forest` and sticks to the bottom (above the tab bar on phones): how many are picked, "Alege-i pe toți (62)" in `lime`, one select with everything that can be changed, "Aplică" in `lime`, "Șterge" and ×. Messages go to the top while it is there.
- After a guest is added, the message has "Vezi în listă": it goes to their page and their row, which is `selected` until another page, search or filter is picked.
- Sorting: one column at a time, a small arrow beside the header.
- A row changed under a filter, or a ticked task, stays in its place on `soft`, its text in `muted`, until another search, filter, order or part is picked. The message names it and has "Revocă": "Ana Pop și Dan Pop: Vin".
- To-do: "De făcut (5)", "Întârziate (1)", "Terminate (3)" as chips over the list, one always chosen. What is still to do has a heading for what is late, each month and what has no day: 13px/700 in `ink` on `soft`, on phones a line of its own between the cards. No headings when sorted by another column.
- Done rows fade to `faint` with a line-through title.
- An expense with receipts or photos shows a paperclip tag with their number under its name (see Attachments).
- Another expense's link: "Deschide linkul ↗" under its category, 13px/650 in `forest-ink`, like a venue's "Deschide în hărți ↗". It opens in a new tab.
- Payment: a badge ("Neplătit", "500,00 RON plătit" in amber, "Plătit" in green); until it is paid in full, "Rămas de plată: 1.500,00 RON" sits under it at 12px/600 in `text`, then the due date in `muted`.
- A venue's email, phone and website each start with a 16px icon in `icon-leaf` (mail, phone, web), as they have no labels.
- The tag with a guest's children and their menus wraps on two lines rather than widen the list.
- On phones a guest is one short card: the name, the answer and a 44px arrow ("Mai multe despre …", `aria-expanded`) that unfolds the rest. A vendor's card has its name in bold at the top and its kind as a badge.
- Payments on the Budget page, on phones: two lines without labels. The name at 650 and what is left on the first; the date in `muted` (late in `danger`) and "Am plătit" on the second. A tap anywhere else opens the item's payments. Under them "Arată și 4 cheltuieli plătite", full width.
- RSVP is an inline select tinted by its answer.

Source: `src/features/records/ui/list/RecordsTable.tsx`, `RecordRow.tsx`, `list.css`, `src/shared/styles/tables.css`, `src/features/guests/ui/picked/`.
