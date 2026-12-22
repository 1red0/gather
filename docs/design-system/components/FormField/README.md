# FormField

A label above a 44px input, 7px corners, `line-dark` border. Labels are 13px at 650 in `text`; hints 12px in `muted`.

- Focus: `line-focus` border plus the `focus-glow` ring.
- Required and empty after submit: `.is-invalid` turns label and border danger; a `.form-error` box above the actions says "Completează câmpurile marcate cu roșu."
- Locked (a rule fixes it, or a view-only account): grey `soft` fill, `muted` text, no focus ring, still selectable.
- Two columns in dialogs (`.form-grid`), one on phones; field text is 16px on phones so iOS Safari doesn't zoom.

Source: `src/app/globals.css` (Dialogs and forms).
