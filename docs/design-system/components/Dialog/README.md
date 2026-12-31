# Dialog

The editor: a native `<dialog>` up to 640px, 14px corners, `shadow-dialog`, over a blurred `overlay` backdrop. Heading row (eyebrow + 28px serif title + round ×), the form grid, then a sticky action bar (quiet Cancel, primary Save). Grows in from the centre; on phones it is a full-screen sheet that slides up, with the buttons in reach.

- The page behind never scrolls while a dialog is open, and doesn't shift when its scrollbar goes. The same holds for the phone's slide-in menu.
- A tap outside with unsaved typing shakes it and asks "Pleci fără să salvezi modificările?" in an amber bar instead of closing.
- A new guest's form has a secondary "Salvează și adaugă altul" before the primary Save. It keeps the type, the side, the menu and the ceremonies, puts the cursor back in the name, and the bar says who was added ("Pe listă: … Cine urmează?", 14px/650 in `tint-green-ink`).
- "Importă o listă" is the same dialog in two steps: the pasted text (6 rows, secondary "Deschide un fișier CSV" and "Vezi exemplu", which downloads a filled list and says so under them in `tint-green-ink`, short examples of what else can be written, the detail in `muted` and how to write it at 600 across from it, then the defaults), then the guests as ticked rows of at least 44px on `line`, name 700 with its details in `muted` small text. Why a row is left out stands under it in `tint-peach-ink`. The bar goes "Vezi invitații", then "Adaugă 45 de invitați" with a quiet "Înapoi la listă".
- For who may only look there is no form: "Detalii" opens a small card with the name as its title and only what is filled in, each as a `muted` small label over its value in `text`, 12px apart. A guest's answer, menu, table, plus-one, children and phone come first.
- A name that is on the guest list already is asked about in a small dialog over the form, before it is added again.

Source: `src/features/records/ui/RecordEditor.tsx`, `ui/RecordDetails.tsx`, `ui/editor/`, `src/shared/hooks/useModalDialog.ts`.
