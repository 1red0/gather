# Badge

A one- or two-word label in a soft tint with its matching ink: guest side and type, venue kind, payment state, RSVP, history action. 12px at 650, 3px 9px padding, pill corners.

Each tint pairs with its `-ink` token (all 5:1 or better except `tint-neutral`, flagged):

| Meaning | Tokens |
| --- | --- |
| Bride's side | `tint-rose` / `tint-rose-ink` |
| Groom's side | `tint-teal` / `tint-teal-ink` |
| Family, guests, restaurant | `tint-green` / `tint-green-ink` |
| Friends, godparents | `tint-sand` / `tint-sand-ink` |
| Wedding party, city hall, tasks | `tint-blue` / `tint-blue-ink` |
| Church, photo + video | `tint-purple` / `tint-purple-ink` |
| Paid, accepted, created | `tint-success` / `tint-success-ink` |
| Partial, pending, due | `tint-amber` / `tint-amber-ink` |
| Declined (with line-through), blocked account | `tint-clay` / `tint-clay-ink` |

- A badge may lead with a 14px drawing in its own ink (`.place-glyph`): the ceremonies, the kind of guest (family a house, friend a heart, godparent a candle, bride a dress, groom a suit), the categories of attire, decor, entertainment, photo + video and other expenses, and the history's actions (plus, edit, trash, undo, redo). A venue's badge has none, as its row already has the place's disc.
- `.tag` is the smaller 11.5px variant on guest chips (vegetarian, pending, children) and account names (blocked, `.tag-blocked`).
- `.count-pill` is forest on lime for counts.
- Colour is never the only cue: the word always says the state.

Source: `src/app/globals.css` (Badges and small status labels).
