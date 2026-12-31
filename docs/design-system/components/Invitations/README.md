# Invitations

What a guest's RSVP link opens with, before the answer form: the couple's names, the date, a greeting and a few words, in a drawing the couple picked. It looks hand-made on purpose, like their own save the date: pen lines that draw themselves, watercolour pieces, script lettering.

## The invitation

- Eleven drawings. With the cats: "Pisici în inimă", "Pisici și lujeri", "Lăbuțe de pisică", "Carte poștală cu pisici". Without: "Coroniță cu inimi", "Lujeri", "Câmp cu flori", "Inimă de flori", "Ploaie de inimi", "Plic sigilat", "Carte poștală cu coroniță".
- **Colours:** the `invite-*` tokens only, the same in every palette and in dark, because the pieces are painted for white paper. Lettering is `invite-plum`, the sentence `invite-text`, pen lines `invite-ink`, handwriting `invite-pen`. Only the button and the cover the cats hold shut take the wedding's palette (`forest`).
- **Lettering:** Pinyon Script for names, greeting and date; Square Peg for the back of a postcard; the serif display for the sentence. The first two are never used elsewhere in the app. Two guests get a line each. Names shrink to fit, but not under 5% of the page's width (16px on a small phone): a longer name goes on two or three lines, broken after a space or a hyphen, and "Dragi" then sits beside the first name. The month is in lower case ("18 iulie 2027").
- **Motion:** one performance of at most six seconds: a line draws, leaves unfold along it, flowers open, words are written. A tap shows it finished. Two open on a tap ("Atingeți ca să deschideți"). Under `prefers-reduced-motion` it is simply there.
- One button, "Răspundeți la invitație", always visible once the keyboard reaches it. On the form a quiet "Vedeți din nou invitația" plays it again.

## On the form

The card after an invitation (the form and the thank-you) carries something of its drawing along its top edge (`.inv-motif`), outside the card so nothing sits on the text: a vine, flowers, hearts, or a meadow growing behind it; one red heart after the envelope. The cats sit on the edge only after an invitation that has them. Without an invitation the card stays plain.

- **Whose wedding:** the couple's names stand above the greeting ("Ana & Mihai vă invită la nuntă") and on the thank-you ("Nunta Ana & Mihai"), in the serif display at 19px, `forest-ink` (`.rsvp-couple`). They come from the invitation's words or the guest list; while neither has them, the eyebrow says "VĂ INVITĂM".
- **Each card starts from its top**, with the focus on its title, so that a screen reader says it. The phone's Back button goes from the form to the invitation.
- **After a yes**, each place they come to has "Adăugați în calendar" under its map button: a quiet `forest-ink` link, 14px bold, never a second green button. "Aveți întrebări? Sunați-ne:" with the couple's phone, when they wrote one, stands above "Schimbați răspunsul".
- **Someone else was quicker** on the same link: a card shows their answer, with "Păstrați răspunsul acesta" first and "Înlocuiți-l cu al meu" as the secondary button.

## Choosing one, in Settings

- A row of the "Nunta" group (see InsightPanel): the names and the few words (FormField, each with the letters left once few are left), a "Un invitat" / "Doi invitați" switch (`.segmented`), then `.invitation-picker`, cards of equal height, six across (four on narrow desktops, three on phones, all twelve from 2100px), with the finished drawing in small and its name. The one in use has the `forest-ink` outline on `selected`, like a palette. "Fără invitație" comes first.
- A tap opens it full screen (`.invitation-preview`), playing, over a bar with the same switch, "Încă o dată", "Vezi formularul", "Închide" and "Folosește invitația aceasta". Choosing offers "Anulează" in the toast.

## On the home page

- The first thing beside the title: one invitation playing in a frame (16px corners, `shadow-card`), with a line saying whose it is and "Încă o dată". Its own button opens the preview at the form.
- Further down, all eleven in the same `.invitation-picker`, without "Fără invitație". The preview's bar ends in "Creează un cont" instead of choosing.
- Only an invitation that is a page of its own has its greeting as the page's title (`h1`); in another page it is plain text.

Source: `src/features/rsvp/ui/Invitation.tsx`, `invitation/` (what it shows), `art/` (the drawings), `form/` (the form after it), `InvitationPreview.tsx`, `InvitationSettings.tsx`, `HomeInvitations.tsx`, `RsvpForm.tsx`, `src/features/rsvp/ui/invitation.css`, `src/shared/appearance/vine-lines.ts`.
