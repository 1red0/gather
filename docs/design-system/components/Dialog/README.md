# Dialog

The editor: a native `<dialog>` up to 640px, 14px corners, `shadow-dialog`, over a blurred forest-tinted backdrop. Heading row (eyebrow + 28px serif title + round ×), the form grid, then a sticky action bar (quiet Cancel, primary Save). Grows in from the centre; on phones it is a full-screen sheet that slides up, with the buttons in reach.

- A tap outside with unsaved typing shakes it and asks "Pleci fără să salvezi modificările?" in an amber bar instead of closing.

Source: `src/components/RecordEditor.tsx`, `src/components/useModalDialog.ts`.
