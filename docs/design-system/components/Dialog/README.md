# Dialog

The editor: a native `<dialog>` up to 640px, 14px corners, `shadow-dialog`, over a blurred `overlay` backdrop. Heading row (eyebrow + 28px serif title + round ×), the form grid, then a sticky action bar (quiet Cancel, primary Save). Grows in from the centre; on phones it is a full-screen sheet that slides up, with the buttons in reach.

- The page behind never scrolls while a dialog is open, and doesn't shift when its scrollbar goes. The same holds for the phone's slide-in menu.
- A tap outside with unsaved typing shakes it and asks "Pleci fără să salvezi modificările?" in an amber bar instead of closing.

Source: `src/features/records/ui/RecordEditor.tsx`, `ui/editor/`, `src/shared/hooks/useModalDialog.ts`.
