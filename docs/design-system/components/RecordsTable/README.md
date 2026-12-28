# RecordsTable

Every resource list: a `list-frame` card holding a table with 44px uppercase 12px headers on `table-head` and 58px rows. The first column is the name in `ink` at 600 (a partner below it in `muted`); actions sit right-aligned. Under 900px each row becomes its own card and every cell shows its column name (`data-label`) on the left.

- Sorting: one column at a time, a small arrow beside the header.
- Done rows fade to `faint` with a line-through title.
- An expense with receipts or photos shows a paperclip tag with their number under its name (see Attachments).
- Payment: a badge ("Neplătit", "500,00 RON plătit" in amber, "Plătit" in green); until it is paid in full, "Rămas de plată: 1.500,00 RON" sits under it at 12px/600 in `text`, then the due date in `muted`.
- A venue's email, phone and website each start with a 16px icon in `icon-leaf` (mail, phone, web), as they have no labels.
- The tag with a guest's children and their menus wraps on two lines rather than widen the list.
- RSVP is an inline select tinted by its answer.

Source: `src/components/ResourcePage.tsx`, `src/app/globals.css` (Lists).
