# RoomPlan

The room seen from above, drawn to scale in metres. Not in the static previews: it is an SVG editor.

- **Wrong things** (overlapping, out of the room, in front of the entrance) turn `room-clash` with a `coral` edge and carry a `danger` disc with a "!", so the colour is never the only sign. They are listed by name under the plan in `danger`, each name a link that selects it; the narrowest way between two tables stands after them in `muted`. The list is under the plan so the plan never moves while something is dragged.
- **Focus** is a `focus-ring` line around everything the thing takes, chairs included; dashed while it is carried.
- **What is selected or on its way** is drawn over everything else.
- **Moving:** a mouse drags at once; a finger lifts a table after a 250 ms hold and scrolls the page before that; two fingers zoom. With the keyboard the plan is one Tab stop: arrows walk from thing to thing, Space picks up and puts down, Escape puts back.
- **Turning:** ↺, the angle as a number, ↻, in one row of the panel.
- **A locked table** carries a `forest` disc with a lock at its top left; its panel says "Unlock" and hides the shape and the turning.
- **A table's panel** lists its guests as party chips side by side (`.party-chip`, as wide as their name). One that is tapped is picked: the bar says so, and the next table with room that is tapped seats them there at once, with Undo. "+ Seat someone here" opens a search over those without a table who still fit.
- **On a phone**, while nobody is picked, a white strip over the tab bar (`.next-guests`) holds those without a table in one row, so the next one is picked without leaving the plan. The panel and the preset layouts take its place.
- **Choosing a layout** (`arrange/`): a wide dialog with the big picture of the chosen layout and a card for each way. Tables that would move are `lime`, the ones that stay are white, and a line under the picture says so in words. Which tables fit is a tag on the card: green when all do, amber when some don't, then with what would help. Nothing is saved before "Keep this layout". The button and the dialog are called "Preset layouts".
- **Choosing a layout on a phone:** no dialog. The plan itself shows the chosen layout, as wide as the screen and with zoom. Under it a panel that stays in reach over the tab bar holds the three ways side by side, which tables to place, "Cancel" and "Keep this layout"; the words come after the plan.
- Buttons that have reached their end (zoom) use `aria-disabled`, so the keyboard keeps its place.

Source: `src/features/seating/ui/room/`.
