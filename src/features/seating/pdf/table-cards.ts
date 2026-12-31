/** The cards of all tables with guests, two to a row. */
import { seatsFor } from "../model/seating";
import {
  atColumnTop,
  columnLeft,
  columnSpace,
  endColumns,
  newColumnsPage,
  nextColumn,
  pickEmptiest,
  startColumns,
  takeRoom,
  type Columns,
} from "@/shared/pdf/columns";
import type { Pdf } from "@/shared/pdf/pdf";
import { clean, wrapText } from "@/shared/pdf/words";

import { menusOf, nameWithChildren, type SeatedTable } from "../model/seated";
import {
  CARD,
  cardHeight,
  drawCard,
  guestsHeight,
  headHeight,
  vegWidth,
  type Card,
  type CardGuest,
} from "./table-card";

/** A table's whole card, its text wrapped to `width`. */
function cardOf(pdf: Pdf, { table, title, guests }: SeatedTable, width: number): Card {
  const inside = width - CARD.padX * 2;
  const nameWidth = inside - CARD.numberWidth - vegWidth(pdf) - 14;
  return {
    table,
    title,
    taken: seatsFor(guests),
    first: true,
    menus: wrapText(menusOf(guests), pdf.regular, CARD.menusSize, inside),
    guests: guests.map((guest, index) => {
      const lines = wrapText(nameWithChildren(guest), pdf.regular, CARD.size, nameWidth);
      const diet = guest.diet ? wrapText(clean(guest.diet), pdf.bold, CARD.dietSize, nameWidth) : [];
      const height = lines.length * CARD.line + (diet.length && diet.length * CARD.dietLine + 2);
      return { guest, number: index + 1, lines, diet, height };
    }),
  };
}

/** How many guests fit in `space` on a part of a card: at least one, and one is left for the part with the menus. */
function guestsThatFit(guests: CardGuest[], space: number): number {
  let count = 1;
  while (count < guests.length - 1 && guestsHeight(guests.slice(0, count + 1)) <= space) count++;
  return count;
}

/** A card taller than a whole column, as the part that fits and what is left of it. */
function splitCard(card: Card, space: number): [part: Card, rest: Card | null] {
  const count = guestsThatFit(card.guests, space - headHeight(card.first) - CARD.padBottom);
  if (count === card.guests.length) return [card, null];
  return [
    { ...card, guests: card.guests.slice(0, count), menus: [] },
    { ...card, guests: card.guests.slice(count), first: false },
  ];
}

function placeCard(pdf: Pdf, columns: Columns, card: Card): void {
  const top = takeRoom(columns, cardHeight(card));
  drawCard(pdf, card, { x: columnLeft(columns), top, width: columns.width });
  takeRoom(columns, CARD.gap);
}

export function drawTableCards(pdf: Pdf, seated: SeatedTable[]): void {
  const columns = startColumns(pdf, { count: 2, gap: 14, balanced: true });
  for (const entry of seated) {
    let left: Card | null = cardOf(pdf, entry, columns.width);
    while (left) {
      pickEmptiest(columns);
      // A card that does not fit moves whole to a new page, never split or beside it.
      if (cardHeight(left) > columnSpace(columns) && !atColumnTop(columns)) newColumnsPage(pdf, columns);
      const fits: boolean = cardHeight(left) <= columnSpace(columns);
      const [part, rest]: [Card, Card | null] = fits ? [left, null] : splitCard(left, columnSpace(columns));
      placeCard(pdf, columns, part);
      if (rest) nextColumn(pdf, columns);
      left = rest;
    }
  }
  endColumns(pdf, columns);
}
