# FormField

A label above a 44px input, 7px corners, `line-dark` border. Labels are 13px at 650 in `text`; hints 12px in `muted`.

- Focus: `line-focus` border plus the `focus-glow` ring.
- Required and empty after submit: `.is-invalid` turns label and border danger; a `.form-error` box above the actions says "Completează câmpurile marcate cu roșu."
- Locked (a rule fixes it, or a view-only account): grey `soft` fill, `muted` text, no focus ring, still selectable.
- Two columns in dialogs (`.form-grid`), one on phones; field text is 16px on phones so iOS Safari doesn't zoom.

## Rows of fields

A list the couple adds to one by one (a church's fees, an item's payments) is one `.form-field.is-wide` group: its label, the rows, a secondary "+ Adaugă…" button with the running total beside it in `muted`, then the hint.

- Payment row (`.payment-row`): date, amount, currency, note and a 36px round × in one line, 8px apart. On phones (640px and below) it becomes date and ×, amount and currency, then the note, with a `line` rule under each payment.
- A payment in another currency than its item says under it what it counts as and the rate, 12px `muted`: "Se socotește 250,00 EUR · 1 EUR = 5.0100 RON".
- A price's label ends with the item's currency: "Preț (EUR)".
- A payment's receipts sit under it (see Attachments).
- View-only accounts see the rows locked, without × or the add button.

Source: `src/app/globals.css` (Dialogs and forms).
