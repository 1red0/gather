# Weddings

The weddings a person is part of, reached from the open wedding's name at the top of the menu. After signing in, someone in several weddings (or none) starts here. "Toate conturile", the master account's own page, is described at the end.

## Weddings page

- Groups, each a 21px serif title over a grid of cards (`.wedding-cards`, 280px or wider): "Nunțile mele" (the ones they made) and "Nunțile altora". The master account also gets "Toate celelalte": every other wedding. A group with nothing in it isn't shown.
- One `.wedding-card` per wedding. An 8px ribbon on its top edge shows the wedding's own palette (`forest`, `leaf`, `lime` in their light values, like the swatches in Settings), so weddings are told apart at a glance. Then the name in 24px serif, the date after a 16px calendar in `icon-leaf`, with "Peste 167 de zile" in `muted`, and for a wedding someone else owns its owner and your role as a `.tag`.
- One button per card: "Deschide" (secondary). The open wedding comes first in its group, with a `forest-ink` outline, a green "Deschisă acum" `.status-pill` and "Mergi la plan" as the only primary button in the list.
- Everything else is in the card's ⋯ menu (see below): "Redenumește" for admins, "Ieși din nuntă" for shared weddings, "Anulează nunta" and "Șterge" for its owner.
- **A cancelled wedding** has an "Anulată" `.tag` and "Se șterge după 30 ian. 2027" on its card, in place of the days left, and "Nunta are loc totuși" in its menu. Over every page of its plan a quiet `.inline-notice` says until when it can be seen and downloaded, and nothing on the pages can be changed.
- From 8 weddings up a SearchBox finds them by name or owner.
- The master account sees two things more. Above the groups, an InsightPanel "Spațiu pentru chitanțe" with a `.cost-track` bar and its figures (`.storage-figures`, see InsightPanel): used, remaining, total, given to weddings and left to give, with a secondary "Schimbă totalul". On each card, a 13px `muted` line "Spațiu: 12 MB din 128 MB", and "Schimbă limita de spațiu" in its ⋯ menu. Both open a small dialog with one number field in MB; the hint says the most that can be given, and an `.inline-notice` says what a risky number would mean. Saving offers "Revocă" in the toast.
- Renaming offers "Revocă" in the toast. Leaving asks first. Deleting can't be undone, so its small dialog asks for the wedding's name, and "Șterge definitiv" stays off until it matches.
- "Nuntă nouă" stays on at the limit of weddings an account may own, but its dialog then says so in place of the form, with who to write to for more and one "Închide" button.
- Opening or creating a wedding loads the app again in its colours, on the dashboard.
- On phones the cards stack and their button fills the width. With no wedding, an EmptyState says how to get one; the page's "Nuntă nouă" button is the only add button.

## Actions menu

`.actions-menu`: a round `.icon-button` with three dots (icon `more`) that opens a short list (`.actions-menu-list`, `shadow-popover`) under it, or above it near the bottom of the screen. Use it when a card or row has actions people rarely need; the main one stays a visible button. What can't be undone comes last, in `danger`. Escape, a tap outside or Tab past the end closes it. The button's label names the item ("Mai multe pentru Ana și Mihai"). Items are 40px tall, 44px on phones.

## All accounts page

- Only for the master account, in the menu under the open wedding's name (see Sidebar).
- First a line in 14px `text` with how many weddings an account may own, and a secondary "Schimbă limita obișnuită" (`.accounts-limit`). It opens a small dialog with one number field; saving offers "Revocă" in the toast.
- A SearchBox (username, email or wedding) with the number of accounts beside it, over one white list (`.account-list`), one row per account (`.account`): the initial in a 40px `avatar` disc; the name (the master's with a "Cont principal" `.tag`, a blocked one with "Blocat" in `.tag.tag-blocked`) with its email ("Fără email" when there is none, followed by "Se conectează cu Google" when that is linked), the last sign-in, how many weddings it owns out of how many it may ("Nunți proprii: 1 din 3", not for the master) and a temporary password's last day in 12px `muted` lines; its weddings as small `soft` boxes, each with the role; the ⋯ menu.
- "Acces la nunți", first in the menu, opens a small dialog with every wedding and a select each ("Fără acces" or a role), saved at once; the owner's is locked. "Generează o parolă nouă", "Blochează contul" and "Șterge contul" ask first; on a blocked account "Deblochează contul" takes the place of the first two and works at once. The master's own row has none of these. "Schimbă limita de nunți" (not on the master's row either) opens the same number dialog for one account, where an empty field means the usual limit. "Adaugă un email" or "Schimbă emailul" opens a small dialog with one field, on every row without a linked Google account.
- On phones the weddings go under the name.

Source: `src/features/weddings/ui/Weddings.tsx`, `Storage.tsx`, `NumberDialog.tsx`, `Accounts.tsx`, `AccountAccess.tsx`, `ActionsMenu.tsx`, `MemberDialogs.tsx`, `SmallDialog.tsx`, `src/features/planner/ui/WeddingLink.tsx`, `weddings.css`, `src/shared/styles/people-lists.css`.
