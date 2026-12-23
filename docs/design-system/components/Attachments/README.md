# Attachments

The receipts, contracts and photos of an expense, and the receipt of each of its payments: one line per file, inside the item's dialog. Shown only to accounts that may see receipts.

- A line (`.attachment`): 44px high, `soft` fill, `line` border, `radius-sm`. A 16px icon (photo for pictures, documents for the rest), the name as a `link` that opens the file in a new tab and is cut with "…" when long, size and date in 12px `muted`, then the 36px round ×.
- Uploading: the paperclip, "Se încarcă… 40%" and a 4px bar in `leaf`. A file of an expense or payment that isn't saved yet says "Se adaugă când salvezi".
- Refused or failed: `danger` border and the reason in `danger` on its own line; × clears it. The other files go on.
- Removed: at once, without a question. The line stays, name struck through in `muted`, with "Anulează" in place of the ×.
- Adding: a secondary "Adaugă fișiere" button for the item; under a payment a quieter text link, "Adaugă chitanța", in `.payment-files`. On touch devices "Fă o poză" beside it opens the camera.
- In lists and on the budget, an item with files carries a `.tag` with the paperclip and their number (`.files-badge`), lined up with its name's text; a hidden "2 fișiere" says it to screen readers.
- An account that may see but not change them gets the lines without × and without the buttons.

Source: `src/components/Attachments.tsx`, `src/app/globals.css` (Dialogs and forms).
