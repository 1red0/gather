# Home

The public home page (`/` in Romanian, `/en` in English), for people who don't have an account yet, and the notice over the demo.

## The page

- One thing stands out: a guest's invitation, playing beside the title (see Invitations). Everything around it is quiet: `paper` ground, words aligned left, no vines, no icons.
- **Type:** the title is the display serif, 36 to 68px with the screen's width, at most 17 characters a line; section titles 28 to 42px; text 16px, at most 62 characters a line. No eyebrows above titles.
- **Order:** title and invitation; all the drawings; four screens of the app, each with a picture that opens the same page of the demo; the rest of the features and the questions as plain lists in columns; the two buttons again; footer.
- **Containers** (`.home-box`): the pickers, the rest of the features and the questions stand each in one box: `surface` ground, 1px `line-dark` border, 16px radius, no shadow, 22 to 48px of room inside. One box for the whole section, never one for each item.
- **Pickers:** "Luminos sau întunecat" (the segmented Sistem / Luminos / Întunecat) and "Culorile nunții" (the four swatches), the same as in Settings, above the pictures of the app. A pick changes the page, the pictures and the demo at once.
- **Buttons:** always the same two, "Creează un cont" (primary) and "Încearcă demo-ul" (secondary), 48px high, one under the other on phones.
- **Pictures** are taken from the demo in both languages, both themes and all four palettes (`public/home`), on a 1px `line-dark` border with `shadow-lift`. Phones get pictures of the phone's screens.
- RO / EN is the `.lang-switch` pill as two links, since each language has its own address. Until something is picked, the page follows the device, in green.

## The demo's notice

`.demo-notice`, above every page of the demo, inside the content column: `tint-blue` ground, `tint-blue-ink` text, one sentence and the link "Creează un cont". The menu ends in "Creează un cont" and "Ieși din demo" where the account is in the app.

Source: `src/components/Home.tsx`, `HomeAppearance.tsx`, `HomeInvitations.tsx`, `home.css`, `DemoNotice.tsx`, `src/app/globals.css`.
