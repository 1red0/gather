# MetricCard

A dashboard number: a 28×4px colour tick, a 13px label in `muted` after a 16px icon in `icon-leaf`, the value in the display serif at 30px with tabular numerals, and a 12px note. Four in a row, two under 1080px. The tick says which family the number belongs to: `leaf` (guests, seats), `gold` (money), `coral` (what's left or late), grey by default. Money values shrink with the screen (clamp 20–30px) so four still fit.

The Budget page starts with three: paid, left to pay and the next payment (its amount, then what it is for and the date). On phones the first two share a row and the next payment has one of its own; gifts have their own pair further down.

Icons: calendar (the next payment), guests, check (yes, paid), furniture (seats), seating (needs a table), clock (still to pay), favors (gifts), balance (gifts minus costs).

In the looks "Frunze în formă de inimă", "Numere care cresc" and "Save the Date" a small drawing in the top right corner takes the tick's place (see Looks).

On the dashboard the whole card is a link to what it counts (its label is the link, stretched over the card), such as the guests who said yes.

Source: `src/shared/ui/MetricCard.tsx`.
