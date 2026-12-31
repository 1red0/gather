# SeatTable

A table card on the seating page: serif name and seat count (`tint-green-ink` when the table is full), a row of 12px seat dots (`leaf` taken, `coral` over capacity, outlined free), then the guests as chips. The wedding-party table gets a 4px `table-red` top border, the parents' table `table-blue` (the same colours mark them in the room plan and the PDF).

- In the looks with growing numbers the dots are small leaves: painted when taken, a dashed outline when free, `coral` when over (see Looks).
- `.party-chip` is a draggable guest (or couple) with its tags; selected, it turns lime-tinted with a forest ✓ badge. Who declined has the name struck through in `muted` and a clay tag, never a faded chip.
- **Allergies and diets:** a line of their own under the tags (`.guest-diet`, `--text-small`, bold, `tint-clay-ink`), after the person's name when two come together. The same words are in the guest list, the dashboard's new answers and the seating PDF.
- The foot of the card counts the menus, each after its own drawing (`.menu-with-icon`, 12px apart).
- A drop target gets a `leaf` border and glow.
- **Swapping:** "Swap seats" in the bar turns lime and the next guest that is picked changes places with this one. A guest dropped on somebody at a full table gets a toast with the same button.
- **Several at once:** "Pick more guests" in the bar turns lime, and every guest that is picked joins the ones before; the bar says how many they are and how many chairs they need. Ctrl or Shift and a click does it too, and dragging one of them takes all of them. While several are picked, "Swap seats" is gone.
- **Found at their table:** a search lists guests who have a table under a "Seated" heading, each a white row with the plan's icon and the table's name in `forest-ink`; it opens the table on the plan.
- **No wedding-party table:** an amber note (`.missing-table`, `tint-amber`) over the guests without a table, with "Add it back".
- With the keyboard, Enter on a guest goes to the list of tables in the bar, Escape lets go of the guest, and once seated the next guest has the focus. Each table's name is a heading.
- On phones tables collapse to a heading that opens on tap.

Source: `src/features/seating/ui/tables/TableCard.tsx`, `PartyChip.tsx`, `UnseatedPanel.tsx`.
