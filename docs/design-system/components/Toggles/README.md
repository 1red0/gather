# Toggles

Shapes of one-of-many choice, all with `aria-checked`, one stop for Tab, and the arrow keys choose (`RadioGroup`):

- `.segmented` / `.view-switch`: a grey track, the chosen option lifts to `surface` with `shadow`; a `.view-switch` option starts with a 16px icon in its text colour (Listă / Plan, or Sistem / Luminos / Întunecat in Settings, where it is as wide as the fields under it and fills the row on phones).
- `.lang-switch`: the RO / EN pill; the active one is white on forest (on the sidebar, forest on cream). Left of RO / EN, everywhere it appears (menu, sign-in, RSVP card), the same pill holds the theme choice as three 16px icons (theme-system, theme-light, theme-dark); each has a label and a tooltip. In the menu only, the RON / EUR pill comes after RO / EN and wraps to a second row; the EUR side's tooltip gives the exchange rate.
- `.filter-chips`: pills that fill forest when on.
- `.palette-picker`: the wedding's colours in Settings, one card per palette with its name under a swatch of that palette's own light `forest`, `leaf` and `lime` (the same swatch whatever the page shows). The chosen card has a `forest-ink` border on `selected`. Four across, two on phones.

Source: `src/shared/styles/switches.css`, `settings.css`, `src/shared/appearance/QuickSwitches.tsx`, `CurrencySwitch.tsx`.
