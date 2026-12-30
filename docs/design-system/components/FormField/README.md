# FormField

A label above a 44px input, 7px corners, `--field-line` border (3:1 or more). Labels are 13px at 650 in `text`; hints 12px in `muted`; both 14px on phones.

- Focus: `line-focus` border and the 2px `focus-ring` outline, offset 1px.
- Required and empty after submit: `.is-invalid` turns label and border danger; a `.form-error` box above the actions says "Completează câmpurile marcate cu roșu." Only a required field is marked, never an optional or locked one: in a group of fields (a payment's row) only the box that is missing something (`aria-invalid`) turns red, not its neighbours or the group's label.
- Locked (a rule fixes it, or a view-only account): grey `soft` fill, `muted` text, no focus ring, still selectable.
- Two columns in dialogs (`.form-grid`), one on phones; field text is 16px on phones so iOS Safari doesn't zoom.

## Sign-in card

Signing in, signing up and choosing a password share one card (`.login-card`, 420px, `radius-card`): the RO / EN and theme switches, the logo, eyebrow, title, one line of text, the fields, then a full-width 48px primary button (`.login-submit`). Under it one centred 14px `muted` line with a `link` to the other page (`.login-other`: "Nu ai cont? Creează un cont"), and on the sign-up page a 12px `muted` note on what the app stores (`.login-note`). A mistake shows in one `.form-error` box above the button.

A page whose data can't be loaded shows the same `.form-error` box where the data would be, with the reason and a `link-button`, "Încearcă din nou". What the page also works without (receipts, the exchange rate) is said in an error toast instead.

Where Google is set up, signing in and signing up offer it too, under the primary button: a 12px `muted` "sau" between two `line` rules (`.login-or`), then the Google button (see Button). Someone whose Google account is new here gets the same card. First comes a `soft` box (`.link-existing`) for people who already have an account, with a secondary "Conectează-te și leagă-l"; then "sau creează un cont nou" between the two rules, the Google email in a locked field and the username. When an account already has that email, the card only offers signing in to link it, as the primary button. Someone linking signs in on the usual card, without the Google button.

Under the card, centred on `paper`, a 13px `link` line opens the privacy notice in a new tab (`.privacy-link`: "Datele tale și confidențialitatea (GDPR)"), also under the RSVP and invitation cards and at the end of Settings. On the pages for people who are signed out (signing in, signing up) a line like it above that one (`.login-home`: "Spre pagina principală") goes to the home page in the page's language, and so does the logo on the card.

## Long text page

A page that can't be shown (an address nothing is at, or a page that failed) uses the same card without the switches and the logo: eyebrow ("PAGINA NU EXISTĂ", "CEVA NU A MERS"), title, one line that says what to do, and one primary button.

The privacy notice is a page to read, so its card is wider (`.privacy-card`, 720px, on top of `.login-card`): the switches, the logo, eyebrow, title and one line of text as on the sign-in card, then sections with a 22px display title and 15px `text` at 1.6 line height, lists with 6px between items, `link` links underlined, and a `.login-note` with the date of the last change.

## Exchange rate

An item's rate is a wide group (`.rate-row`): a select ("Cursul de azi, actualizat zilnic" / "Cursul dintr-o zi aleasă") and, for a chosen day, a date beside it (under it on phones). Below, 12px `muted` (`.rate-value`), the rate it gives: "Curs EUR/RON: 1 EUR = 5,0100 RON · BNR · 1 dec. 2026". What is left to pay has the same control, with "Același curs ca la preț" first.

## Estimated and real price

When a restaurant's drinks price per person is an estimate, the form also asks for the final price of all the drinks. Once it is entered, a wide `soft` box with a `line` border (`.drinks-comparison`) sits under it: "Estimat de persoană" and "Real de persoană" side by side (12px `muted` labels, 16px tabular figures), then the difference in words at 13px/650 ("Cu 8,00 RON mai puțin de persoană decât estimarea"), then a hint saying how many guests it is split between. The difference is never told by colour.

## Amount

A field for money is a text box with the decimal keyboard, never a number box, so it takes an amount as people write it: "5000", "5.000", "5 000,50" and "5,000.50" all work. Three digits after a point or a comma are thousands. Under it, 12px `muted` (`.amount-read`), what was understood: "= 5.000,00 RON". An amount that can't be read, or is too large, says why in the same place in `danger`, and the form isn't saved. For more than one piece of decor the hint multiplies: "13 × 2.340,00 RON = 30.420,00 RON".

## Date

The browser's own date field (`DateInput`), from 2000 to 2100. A year typed with two digits is read as one of this century when the field is left. A day that has passed is questioned where it matters, never refused: the event's days in an `.inline-notice`, a new wedding's in the hint, a payment from more than three years ago in 12px `warning-ink` under its row.

## Rows of fields

A list the couple adds to one by one (a church's fees, an item's payments) is one `.form-field.is-wide` group: its label, the rows, a secondary "+ Adaugă…" button with the running total beside it in `muted`, then the hint.

- Payment row (`.payment-row`): date, amount, currency, note and a 36px round × in one line, 8px apart. On phones (640px and below) it becomes date and ×, amount and currency, then the note, with a `line` rule under each payment.
- A payment in another currency than its item says under it what it counts as and the rate, 12px `muted`: "Se socotește 250,00 € · 1 EUR = 5,0100 RON".
- Payments that add up to more than the price say so beside the total, in `danger`: "Cu 500,00 RON mai mult decât prețul". Nothing is blocked.
- A price's label ends with the item's currency: "Preț (EUR)".
- A payment's receipts sit under it (see Attachments).
- View-only accounts see the rows locked, without × or the add button.

Source: `src/shared/styles/forms.css`, `dialogs.css`.
