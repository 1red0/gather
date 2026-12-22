# Toggles

Three shapes of one-of-many choice, all with `aria-checked`:

- `.segmented` / `.view-switch`: a grey track, the chosen option lifts to `surface` with `shadow` (Listă / Plan, or Sistem / Luminos / Întunecat in Settings, where it fills the panel).
- `.lang-switch`: the RO / EN pill; the active one is white on forest (on the sidebar, forest on cream). Left of RO / EN, everywhere it appears (menu, sign-in, RSVP card), the same pill holds the theme choice as three 16px icons (theme-system, theme-light, theme-dark); each has a label and a tooltip.
- `.filter-chips`: pills that fill forest when on.
- `.currency-toggle` (on forest): the chosen one is forest on lime.

Source: `src/app/globals.css` (Room plan, Settings, Language switch, Seating).
