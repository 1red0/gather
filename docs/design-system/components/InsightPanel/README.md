# InsightPanel

The dashboard panel: `surface` card, `line` border, `radius`, `shadow`, 20px 22px padding. Heading row: eyebrow + 24px serif title on the left, a `link` coloured link on the right (turns `forest-ink` on hover). Bars inside are 7px tracks (`soft-strong`) filled in `leaf` and grow from the left when they appear; in the looks with growing numbers they are stems and a wreath instead (see Looks).

- On the Settings page each topic is one panel, 560px wide at most, with its form inside: fields in one column 16px apart, the button at the right end (full width on phones). The last one, "Șterge-ți contul", has a secondary button in `danger` that opens a small dialog: the person's weddings as a list of `.checkbox-field` (`.own-weddings`; one that can't stay is ticked and locked), 12px `muted` hints, the password, then "Anulează" and "Șterge contul meu" in `danger`.
- "Email" is one field with "Salvează emailul". While a Google account is linked the field is locked, there is no button, and the hint says the email is Google's.
- "Conectare cu Google" shows the linked account as Google's mark and the email at 650 (`.google-account`), a hint on how they can sign in, then a secondary "Dezleagă contul Google", disabled while there is no password to sign in with. Someone without a password gets, in place of the password form, a hint and a secondary "Confirmă cu Google"; the form shows once Google has confirmed them.
- "Spațiu pentru chitanțe" (admins only) shows how full a wedding's storage is: the 7px bar, `coral` once it is full, then `.storage-figures`: used, remaining and total, each a 13px `muted` label over an 18px figure at 650, side by side and wrapping. A last line says who to write to for more, with the address as a `link`.
- An account without an email sees an `.inline-notice` above the dashboard (`.add-email`) with an underlined "Deschide Setările" in the notice's own colour. It goes away once there is an email.

Source: `src/components/Dashboard.tsx`, `src/components/Settings.tsx`, `src/components/Storage.tsx`, `src/app/globals.css` (Dashboard and budget).
