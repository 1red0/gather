# Members

Who has an account and what each may do. Only admins see the page (menu, "Cont").

- One white list (`.member-list` on `.list-frame`), one row per account (`.member`), split by `line`: name and last sign-in, then the role, then the permissions as checkboxes: the budget and gifts, then receipts. Without the budget one, a 12px `muted` line says what is hidden from them. On phones the three stack.
- Every choice is saved at once, with "Revocă" in the toast. Under the role one 12px `muted` line says what it means.
- What can't be changed looks locked (`soft` fill, `muted` text): your own role, the role of the wedding's owner (tagged "Proprietar", with no remove button), and the permissions of an admin, who always has them all.
- The name carries a "Tu" `.tag` on your own row. A temporary password still in use is a `muted` line with its last day; an expired one is in `danger`.
- "Invită cu link" is the page's primary button. For the master account it is the secondary one, beside "+ Adaugă membru" (by username), which nobody else has. "Generează o parolă nouă" is the master account's too.
- The invite dialog (`.link-dialog`) asks for the role and permissions (the budget one follows the role: ticked for an editor, not for a viewer), then shows the link in their place, once: "Copiază linkul" is primary, and phones that can share also get "Trimite linkul". A tap outside doesn't close it until the link was copied or sent.
- Links nobody used yet are a second white list under the members ("Invitații nefolosite încă", `.open-invites`, rows `.invite`): the role, then the last day in a 12px `muted` line, and "Anulează invitația". With none, the list isn't shown.
- An invite link opens a sign-in card (see FormField): the wedding's name as the title, one sentence on what the role may do, then "Creează un cont" (primary) and "Am deja cont". Signed in, it is one button, "Intră în nuntă ca …". A link that no longer works says so in a `.form-error`.
- "Generează o parolă nouă", "Predă nunta" (only the owner and the master account see it), "Scoate din nuntă" and "Anulează invitația" ask first, in a small dialog (`.link-dialog`, 480px, 20px serif title, two equal buttons), because they can't be undone. The one for a new password also says that a linked Google account is unlinked.
- A username that already has an account isn't added at once: the dialog stays open with an `.inline-notice` asking if this is the person you mean, and the primary button becomes "Da, adaugă". No password follows, only a toast. Typing another username takes the notice away.
- The temporary password is shown once, inside a message ready to send, with "Copiază mesajul" as the primary button; phones that can share also get "Trimite mesajul".
- On the first sign-in the page to choose a password looks like the sign-in page (see FormField, "Sign-in card").

Source: `src/features/weddings/ui/Members.tsx`, `MemberDialogs.tsx`, `InviteDialogs.tsx`, `InviteCard.tsx`, `SmallDialog.tsx`, `NewPassword.tsx`, `members.css`, `src/shared/styles/people-lists.css`.
