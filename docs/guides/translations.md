# Texts and translations

Read this before adding or changing any text people read.

- Interface text is translated (`src/shared/i18n`): write it in English inside `t("…")` / `tn(n, one, many)` and add the Romanian text to `src/shared/i18n/ro/`, in the file of the feature that shows it (`common.ts` when several do); `tests/app/i18n.test.ts` fails on a missing one, and on one nothing shows any more. Romanian is the default. The API stays in English: a refusal carries a code, which the screens translate ([api.md](api.md)), and history summaries are shown through `translateSummary()` (add a pattern there for a new summary).

- The Romanian text is what most people read. Write it as a Romanian would say it, not word by word, with full diacritics (ș and ț with a comma below).
- The planner says "tu" (`Încearcă din nou`). A guest's page says "voi" to two guests and, politely, to one (`Dragă Ana`, but `Veniți la nunta noastră?`), never "tu" in between. The privacy notice is formal.
- Don't guess whether someone is a man or a woman: `Oprești accesul pentru {name}?`, not `Îl scoți pe {name}?`; `Răspuns: {name}`, not `Răspunsul lui {name}`; `La masa 2: {name}`, not `{name} așezat la masa 2`.
- One thing has one name. Look the word up in `src/shared/i18n/ro/` before choosing another. Settled ones: `invitați` (`oaspeți` only beside `invitație`), `link de răspuns` (for RSVP links), `nume de utilizator`, `Editează` on buttons (not `Modifică`), `Revocă` for undo and `Anulează` for cancel, `Vin`, `Nu vin` and `Fără răspuns` for an answer, `Termen` for a due date, `Rămas de plată`, `Fără masă`, `Descarcă` for a download.
- `tests/app/wording.test.ts` checks what a program can of the above. Settled a new word? Add it there.
- Short, whole sentences that say what to do next. No exclamation marks, no technical words.
- `tn(n, one, many)` picks the form by the number; Romanian's `de` (`20 de invitați`) is added by itself where the text has `{de}` right after a number, in `t()` too: `{seats} {de}locuri`.
- Changing the English text changes its key: change it in the Romanian file too.
- New Romanian wording in a PR is listed in its description, for Andrei to read.
