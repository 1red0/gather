# Weddings

The weddings a person is part of, reached from the open wedding's name at the top of the menu. After signing in, someone in several weddings (or none) starts here.

- Two groups, each a 21px serif title over a white list (`.wedding-list` on `.list-frame`): "Nunțile mele" (the ones they made) and "Partajate cu mine". The master account also gets "Toate celelalte": every other wedding, with its owner and no role tag. A group with nothing in it isn't shown.
- One row per wedding (`.wedding`), split by `line`: the name, then its date and, for a shared one, its owner in a 12px `muted` line. The open one carries a green "Deschisă acum" `.status-pill`; a shared one its role as a `.tag`.
- The actions sit at the end, "Deschide" last as a secondary button. "Redenumește" is for admins, "Ieși din nuntă" for shared weddings, "Șterge" for its owner.
- For the master account "Toate conturile" is a secondary button beside "Nuntă nouă". It leads to the Accounts page, which isn't in the menu.
- The Accounts page uses the same list, one row per account: the name (the master's with a "Cont principal" `.tag`), then its weddings with the role in each, the last sign-in and a temporary password's last day in 12px `muted` lines. "Acces la nunți" opens a small dialog with every wedding and a select each ("Fără acces" or a role), saved at once; the owner's is locked. "Generează o parolă nouă" and "Șterge contul" ask first; the master's own row has none of them.
- Renaming offers "Anulează" in the toast. Leaving asks first. Deleting can't be undone, so its small dialog asks for the wedding's name, and "Șterge definitiv" stays off until it matches.
- Opening or creating a wedding loads the app again in its colours, on the dashboard.
- On phones the actions go under the name. With no wedding, an EmptyState says how to get one; the page's "Nuntă nouă" button is the only add button.

Source: `src/components/Weddings.tsx`, `Accounts.tsx`, `AccountAccess.tsx`, `MemberDialogs.tsx`, `SmallDialog.tsx`, `PlannerShell.tsx`, `src/app/globals.css` (Weddings).
