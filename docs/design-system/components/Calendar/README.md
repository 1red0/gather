# Calendar

The wedding's dates, a month at a time: a `surface` grid with `line` borders and Monday first, and beside it (27% of the width, at least 320px) an insight panel that lists the picked day, or the whole month while none is picked. Up to 1080px the list goes under the grid.

- **Above it**, the month between its two arrows, then a date field (`.calendar-jump`, the app's own, 150px) that goes straight to any day and picks it, then "Astăzi". On phones the field and "Astăzi" stand under the month.
- **An item** (`.calendar-item`) is a 12px label in a 6px-cornered tint, after its 14px drawing, at most two lines: the party `tint-green`, the church `tint-purple`, City Hall and to-dos `tint-blue`, payments due and the last day for RSVP answers `tint-amber`, payments made `tint-success`. The drawing tells apart those of one colour: the places have their own, a to-do the list, a payment due the clock, a payment made the check. Late ones are `danger` on `danger-soft`; a done to-do is struck through.
- **A day** shows up to three items, or two and "încă 2". The whole square picks the day, which turns `selected-strong`; picked again, the month's list comes back. Today's number is on a `lime` disc with `forest` text, days gone by are `muted`, days of the months around lie on `soft`.
- **The list** has each item's drawing in a 30px tinted disc, or a checkbox for a to-do, the name at 650 and a `muted` line: what it is, the amount or the hour and place, and when it is due (`danger` once late). Tapping it opens the same form as on its own page. "Adaugă sarcină" is in the panel's heading and offers the picked day.
- **Kinds** (`.calendar-kinds`) are pills with the kind's drawing in its ink; one that is hidden has a dashed border, no ground and `muted` text.
- With a mouse, a to-do or a payment due is dragged to another day, which gets a `leaf` ring; the toast offers "Revocă".
- On phones (640px) the squares are 52px tall with a 6px dot for each item, up to four, in its ink; the list says what they are. The kinds stand two by two.

Source: `src/features/calendar/ui/` (`CalendarBar.tsx` the buttons, `DateJump.tsx` the date field, `CalendarMonth.tsx` and `CalendarDay.tsx` the month, `CalendarAgenda.tsx` and `AgendaRow.tsx` the list), `calendar.css`, `agenda.css`.
