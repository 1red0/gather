# RoomPlan

The room seen from above, drawn to scale in metres. Not in the static previews: it is an SVG editor.

- **Wrong things** (overlapping, out of the room, in front of the entrance) turn `room-clash` with a `coral` edge and carry a `danger` disc with a "!", so the colour is never the only sign. They are listed by name under the plan in `danger`, each name a link that selects it; the narrowest way between two tables stands after them in `muted`. The list is under the plan so the plan never moves while something is dragged.
- **Focus** is a `focus-ring` line around everything the thing takes, chairs included; dashed while it is carried.
- **What is selected or on its way** is drawn over everything else.
- **Like a map:** a mouse drags the empty floor to look around, a finger slides over it, Ctrl and the wheel or two fingers zoom around the point they are on, and what is in the middle stays there with the zoom buttons. While something is carried to the edge, the plan scrolls by itself. The plan opens where it was left, zoom included; the first time, a phone opens it at 24px a metre so the names can be read.
- **All the screen:** the button with four corners (`.room-plan.is-full`, "Tot ecranul") lets the plan fill the page over the menu, with its tools above it. Escape and Back leave it. A touch phone turned on its side gets it by itself.
- **Undo and redo** (`.room-undo`): two round buttons in the toolbar, with Ctrl+Z and Ctrl+Y, for everything changed on the page since it was opened. The message says what was taken back ("Revocat: …") or done again ("Refăcut: …"). With nothing left they turn `faint` with `aria-disabled`.
- **The panel** of what is selected stands beside the plan on computers, over the list of guests without a table, so it covers no table and the plan keeps its size. On phones it is a sheet over the tab bar, and the selected thing scrolls above it.
- **On a phone** the page has three tabs, "Fără masă", "Mese" and "Plan". The plan's tools (room size, new items, preset layouts) wait behind "Editează planul"; zoom and all the screen stay in reach.
- **Moving:** a mouse drags at once; a finger lifts a table after a 250 ms hold and slides the plan before that. The lifted table's number floats above the finger, which would hide it. With the keyboard the plan is one Tab stop: arrows walk from thing to thing, Space picks up and puts down, Escape puts back, also what the mouse is dragging.
- **Turning:** ↺, the angle as a number, ↻, in one row of the panel.
- **Exact places:** "Unde îi este mijlocul" in the panel holds two fields, from the left and from the top, in metres; a comma or a point. A field saves when it is left or with Enter, and what isn't a number goes back.
- **"Duplică"** (Ctrl+D) puts another one like it in the nearest free place and selects it. A table's copy has nobody at it; the wedding party's and the parents' tables have no such button.
- **Walls and pillars** are `forest-ink` without a name. A round pillar has one size, its diameter ("Ø 0,5 m"), and doesn't turn.
- **A locked table** carries a `forest` disc with a lock at its top left; its panel says "Unlock" and hides the shape and the turning.
- **A table's panel** lists its guests as party chips side by side (`.party-chip`, as wide as their name). One that is tapped is picked: the bar says so, and the next table with room that is tapped seats them there at once, with Undo. "+ Seat someone here" opens a search over those without a table who still fit.
- **On a phone**, while nobody is picked, a white strip over the tab bar (`.next-guests`) holds those without a table in one row, so the next one is picked without leaving the plan. The panel and the preset layouts take its place.
- **Before there are tables** the plan is there already, empty, with its tools open on a phone. The list of tables says "Încă nu sunt mese" (see EmptyState) with two buttons: "Desenează sala" and the primary "Adaugă mai multe mese". With nobody invited, the list of guests says so and links to them, and a phone opens on the tables.
- **Many at once** ("Mai multe mese"): a small dialog with two number fields side by side, how many people that makes under them, and one Undo for all.
- **Choosing a layout** (`arrange/`): a wide dialog with the big picture of the chosen layout and a card for each way. Tables that would move are `lime`, the ones that stay are white, and a line under the picture says so in words. Which tables fit is a tag on the card: green when all do, amber when some don't, then with what would help. Nothing is saved before "Keep this layout". The button and the dialog are called "Preset layouts".
- **Choosing a layout on a phone:** no dialog. The plan itself shows the chosen layout, as wide as the screen and with zoom. Under it a panel that stays in reach over the tab bar holds the three ways side by side, which tables to place, "Cancel" and "Keep this layout"; the words come after the plan.
- Buttons that have reached their end (zoom) use `aria-disabled`, so the keyboard keeps its place.

Source: `src/features/seating/ui/room/`.
