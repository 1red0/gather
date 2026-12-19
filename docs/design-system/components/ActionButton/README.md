# ActionButton

Small row-level actions inside tables, cards and panels: 34px tall, hairline border, 13px at 600. Icon-only on desktop tables (`.icon-action`, with an `aria-label`), icon + text on phone cards.

- `.delete` tints it brick and turns danger on hover; destructive actions always ask first or offer Undo in a toast.
- `.icon-button` is the round 36px control (dialog close ×, zoom, stepper-like controls); its × rotates 90° on hover in dialogs.
- `.link-button` is an underlined text action ("Șterge filtrele").

Source: `src/app/globals.css` (Buttons).
