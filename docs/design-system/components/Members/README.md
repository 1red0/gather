# Members

Who has an account and what each may do. Only admins see the page (menu, "Cont").

- One white list (`.member-list` on `.list-frame`), one row per account (`.member`), split by `line`: name and last sign-in, then the role, then the receipts permissions. On phones the three stack.
- Every choice is saved at once, with "Anulează" in the toast. Under the role one 12px `muted` line says what it means.
- What can't be changed looks locked (`soft` fill, `muted` text): your own role, the role of the wedding's owner (tagged "Proprietar", with no remove button), and the receipts of an admin, who always has them all.
- The name carries a "Tu" `.tag` on your own row. A temporary password still in use is a `muted` line with its last day; an expired one is in `danger`.
- "Generează o parolă nouă", "Predă nunta" (only the owner and the master account see it) and "Scoate din nuntă" ask first, in a small dialog (`.link-dialog`, 480px, 20px serif title, two equal buttons), because they can't be undone. The one for a new password also says that a linked Google account is unlinked.
- A username that already has an account isn't added at once: the dialog stays open with an `.inline-notice` asking if this is the person you mean, and the primary button becomes "Da, adaugă". No password follows, only a toast. Typing another username takes the notice away.
- The temporary password is shown once, inside a message ready to send, with "Copiază mesajul" as the primary button; phones that can share also get "Trimite mesajul".
- On the first sign-in the page to choose a password looks like the sign-in page (see FormField, "Sign-in card").

Source: `src/components/Members.tsx`, `MemberDialogs.tsx`, `SmallDialog.tsx`, `NewPassword.tsx`, `src/app/globals.css` (Members).
