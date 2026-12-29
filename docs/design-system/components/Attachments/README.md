# Attachments

The receipts, contracts and photos of an expense, and the receipt of each of its payments: one line per file, inside the item's dialog. Shown only to accounts that may see receipts.

- A line (`.attachment`): 44px high, `soft` fill, `line` border, `radius-sm`. A 16px icon (photo for pictures, documents for the rest), the name as a `link` that opens the file in a new tab and is cut with "…" when long, size and date in 12px `muted`, then the 36px round ×.
- Uploading: the paperclip, "Se încarcă… 40%" and a 4px bar in `leaf`. A file of an expense or payment that isn't saved yet says "Se adaugă când salvezi".
- Refused or failed: `danger` border and the reason in `danger` on its own line; × clears it. The other files go on.
- × opens a small dialog (see Members) with two choices, each with a `field-hint` under it: "Șterge", which can be brought back, and "Șterge definitiv" in `danger`, which says it is irreversible.
- Removed: the line stays, name struck through in `muted`, with "Anulează" and "Șterge definitiv" (`danger`) in place of the ×. Deleted permanently: the same line, without either.
- Adding: a secondary "Adaugă fișiere" button for the item; under a payment a quieter text link, "Adaugă chitanța", in `.payment-files`. On touch devices "Fă o poză" beside it opens the camera. Both are `.file-button`: the real file field lies unseen over the whole button, so a tap lands on the field itself (a script opening a hidden field is slow or ignored on some iPhones).
- In lists and on the budget, an item with files carries a `.tag` with the paperclip and their number (`.files-badge`), lined up with its name's text; a hidden "2 fișiere" says it to screen readers.
- An account that may see but not change them gets the lines without × and without the buttons.
- In the history a permanent deletion says "Ireversibil" (`.history-final`, 13px `danger`) where the "Revocă" button would be.

Source: `src/features/attachments/ui/AttachmentList.tsx`, `FileRows.tsx`, `AddFiles.tsx`, `SmallDialog.tsx`, `History.tsx`, `src/app/globals.css` (Dialogs and forms).
