# InsightPanel

The dashboard panel: `surface` card, `line` border, `radius`, `shadow`, 20px 22px padding. Heading row: eyebrow + 24px serif title on the left, a `link` coloured link on the right (turns `forest-ink` on hover). Bars inside are 7px tracks (`soft-strong`) filled in `leaf` and grow from the left when they appear.

- On the Settings page each topic is one panel, 560px wide at most, with its form inside: fields in one column 16px apart, the button at the right end (full width on phones).
- "Conectare cu Google" shows the linked account as Google's mark and the email at 650 (`.google-account`), a hint on how they can sign in, then a secondary "Dezleagă contul Google", disabled while there is no password to sign in with.

Source: `src/components/Dashboard.tsx`, `src/components/Settings.tsx`, `src/app/globals.css` (Dashboard and budget).
