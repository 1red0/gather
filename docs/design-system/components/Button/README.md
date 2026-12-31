# Button

The main action control: primary (`forest` ground, `on-forest` text), secondary (outlined, `forest-ink` text) and quiet (text only), 42px tall, 7px corners, 14px at weight 650.

- **Primary** at most once per view, for the thing the page is for ("Adaugă invitat", "Salvează"). An add action puts a lime `+` in a `<span>` before the label.
- **Secondary** for the other page actions (export, filters); **quiet** for Cancel in dialogs.
- Busy: set `aria-busy="true"` and change the label to "Se salvează…"; a spinner appears before it. A button with an icon (the "Descarcă PDF" downloads) keeps its label instead: the spinner takes the icon's place, so the button never changes size while it works.
- A download with nothing to put in its file is off (`disabled`, 60% opacity) with "Încă nu e nimic de descărcat" as its `title`; it comes back by itself once there is data.
- An icon only where it tells the button apart: a download, a filter ("Filtre"), a link to copy ("Invită cu un link"), the page it opens ("Mese și așezare"). Save, Cancel and Close have none.
- One primary button in a page's heading, for what people come there to do ("+ Adaugă masă"), and it stands last; downloads are always secondary.
- Icons inside buttons are 16px line drawings in the text colour; on primary they turn lime.
- **Google** ("Continuă cu Google", "Leagă contul Google"): a secondary button with Google's four-colour G (`.google-mark`, 18px) before the label. The mark is the only drawing whose colours aren't tokens, because Google asks for its own; never redraw, recolour or put it on a primary button. On the sign-in and sign-up cards it is full width and 48px tall (`.login-google`).
- Labels: verb first, sentence case, Romanian by default (English via the RO/EN switch).
- Phones, in a page's heading: the add button floats as a 56px `forest` circle with a lime `+`, 16px from the right and 14px above the tab bar, its label for screen readers only (`.button-add`). Downloads and the other secondary actions go in a small panel behind a 44px ⋯ circle (`.more-actions`), and the heading drops its eyebrow and description.
- Phones, elsewhere: page buttons stretch to share the row in equal columns (`minmax(0, 1fr)`, so one label can't widen the row); under 380px they stack.

Classes: `.button` + `.button-primary | .button-secondary | .button-quiet`. Source: `src/shared/styles/buttons.css`, `more-actions.css`, `src/shared/ui/MoreActions.tsx`.
