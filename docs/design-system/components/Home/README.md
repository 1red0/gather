# Home

The public home page (`/` in Romanian, `/en` in English), for people who don't have an account yet, and the notice over the demo.

## The page

- One thing stands out: a guest's invitation, playing beside the title (see Invitations). Everything around it is quiet: `paper` ground, words aligned left, no icons.
- **Type:** the title is the display serif, 36 to 68px with the screen's width, at most 17 characters a line; section titles 28 to 42px; text 16px, at most 62 characters a line. No eyebrows above titles.
- **Order:** title and invitation; four screens of the app, each with a picture that opens the same page of the demo; all the drawings; the rest of the features and the questions as plain lists in columns; the pickers, under "Potrivește-l cu nunta voastră"; the two buttons again; footer, which also says who made the app and leads to their address.
- **Containers** (`.home-box`): each feature in the list and each question has its own box: `surface` ground, 1px `line-dark` border, 16px radius, no shadow. Features stand three in a row, questions two; two and two up to 860px, one on phones. The section's title stays outside.
- **Pickers:** "Luminos sau întunecat", "Culorile nunții", "Stilul aplicației", "Literele aplicației" and "Textura aplicației", the same as in Settings, together in one box after the questions, so the app comes first. A pick changes the page, its pictures and the demo at once.
- **Decorations** (see Looks): the invitation is dressed like the sign-in card; from 1181px the vine climbs along the page's left edge, with 84px beside it for the text; large pale leaves lie behind the first screen; each container has the number card's small leaf, sprig or flower; the empty page's drawing stands over the last title. They never lie over text.
- **Letters** (see Looks, Lettering): "Titluri caligrafice" sets the page's title in script, 46 to 84px, and section titles in `plum`; the next step adds every heading, the lead and the line under a title; the last one everything. The invitations and RO / EN keep their own letters.
- **Material** (see Looks, Material): "Acuarelă" paints the page and every container as in the app.
- With the heart leaves, the caption under the invitation is in `text`, not `muted`: it stands on the leaf's lines.
- **Buttons:** always the same two, "Creează un cont" (primary) and "Încearcă demo-ul" (secondary), 48px high, one under the other on phones.
- **Pictures** are taken from the demo in both languages, both themes and all four palettes (`public/home`), on a 1px `line-dark` border with `shadow-lift`. Phones get pictures of the phone's screens. They show the usual look; once another look, lettering or material is picked, the demo's real screen fades in over each picture, at the same size, and follows every later pick. It is only looked at: a tap opens the demo.
- RO / EN is the `.lang-switch` pill as two links, since each language has its own address. Until something is picked, the page follows the device, in green.

## The demo's notice

`.demo-notice`, above every page of the demo, inside the content column: `tint-blue` ground, `tint-blue-ink` text, one sentence and the link "Creează un cont". The menu ends in "Creează un cont" and "Ieși din demo" where the account is in the app.

Source: `src/features/home/ui/Home.tsx`, `HomeAppearance.tsx`, `HomeInvitations.tsx`, `home.css`, `DemoNotice.tsx`, `src/shared/styles/invitation-picker.css`.
