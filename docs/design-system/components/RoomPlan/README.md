# RoomPlan

The room seen from above, drawn to scale in metres. Not in the static previews: it is an SVG editor.

- **Wrong things** (overlapping, out of the room, in front of the entrance) turn `room-clash` with a `coral` edge and carry a `danger` disc with a "!", so the colour is never the only sign. They are listed by name under the plan in `danger`, each name a link that selects it; the narrowest way between two tables stands after them in `muted`. The list is under the plan so the plan never moves while something is dragged.
- **Focus** is a `focus-ring` line around everything the thing takes, chairs included; dashed while it is carried.
- **What is selected or on its way** is drawn over everything else.
- **Moving:** a mouse drags at once; a finger lifts a table after a 250 ms hold and scrolls the page before that; two fingers zoom. With the keyboard the plan is one Tab stop: arrows walk from thing to thing, Space picks up and puts down, Escape puts back.
- **Turning:** ↺, the angle as a number, ↻, in one row of the panel.
- Buttons that have reached their end (zoom) use `aria-disabled`, so the keyboard keeps its place.

Source: `src/features/seating/ui/room/`.
