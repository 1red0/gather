/** One table's card: its title and seats, the guests by number, and the menus it needs. */
import { choiceLabel } from "@/features/records/model/choices";
import { TABLE_TYPE_COLORS } from "../model/room/table-size";
import type { Guest, SeatingTable } from "@/shared/domain/records";
import { t } from "@/shared/i18n";
import { COLORS, hex } from "@/shared/pdf/colors";
import { line, text, textRight } from "@/shared/pdf/draw";
import type { Pdf } from "@/shared/pdf/pdf";
import { shortened } from "@/shared/pdf/words";
import { itemAt } from "@/shared/item-at";

import { isPending } from "../model/seated";

/** Measurements, in points. */
export const CARD = {
  header: 24,
  sub: 15,
  padTop: 5,
  padBottom: 6,
  footer: 18,
  footerLine: 9.5,
  line: 12.5,
  dietSize: 7.5,
  dietLine: 9.5,
  size: 9,
  numberWidth: 18,
  padX: 9,
  gap: 10,
  menusSize: 7.5,
  tagSize: 6.5,
};

/** A guest on a card, by their number at the table, with their name wrapped. */
export interface CardGuest {
  guest: Guest;
  number: number;
  lines: string[];
  /** Their allergies or diet, wrapped, under the name. */
  diet: string[];
  height: number;
}

/** A card, or the part of one that a page holds. */
export interface Card {
  table: SeatingTable;
  title: string;
  /** Seats taken at the whole table. */
  taken: number;
  guests: CardGuest[];
  /** The part with the kind of table under its title. */
  first: boolean;
  /** The menus at its foot; none on a part that goes on elsewhere. */
  menus: string[];
}

/** Where a card stands: its left edge, its top and its width. */
export interface CardPlace {
  x: number;
  top: number;
  width: number;
}

export const vegWidth = ({ bold }: Pdf): number => bold.widthOfTextAtSize(t("veg"), CARD.tagSize) + 6;

export const guestsHeight = (guests: CardGuest[]): number => guests.reduce((total, { height }) => total + height, 0);

export const menusHeight = (menus: string[]): number =>
  menus.length ? CARD.footer + (menus.length - 1) * CARD.footerLine : 0;

/** What stands above the guests. */
export const headHeight = (first: boolean): number => CARD.header + (first ? CARD.sub : 0) + CARD.padTop;

export const cardHeight = ({ first, guests, menus }: Card): number =>
  headHeight(first) + guestsHeight(guests) + CARD.padBottom + menusHeight(menus);

/** The colour of the seats taken: a warning when there are more guests than seats. */
function countColor(over: boolean, special: boolean) {
  if (special) return COLORS.white;
  return over ? COLORS.coral : COLORS.lime;
}

function drawHead(pdf: Pdf, { table, title, taken, first }: Card, { x, top, width }: CardPlace): void {
  const special = TABLE_TYPE_COLORS[table.table_type];
  const color = special ? hex(special.stroke) : COLORS.forest;
  pdf.page.drawRectangle({ x, y: top - CARD.header, width, height: CARD.header, color });

  const style = { size: 10, font: pdf.bold, top: top - 7 };
  const count = `${taken}/${table.capacity}`;
  const room = width - CARD.padX * 2 - pdf.bold.widthOfTextAtSize(count, 10) - 10;
  const shown = first ? title : t("{table} (continued)", { table: title });
  text(pdf, shortened(shown, pdf.bold, 10, room), x + CARD.padX, { ...style, color: COLORS.white });
  textRight(pdf, count, x + width - CARD.padX, {
    ...style,
    color: countColor(taken > table.capacity, Boolean(special)),
  });
  if (!first) return;
  const kind = choiceLabel("table_type", table.table_type);
  text(pdf, kind, x + CARD.padX, { size: 7.5, color: COLORS.muted, top: top - CARD.header - 5 });
  line(pdf, { left: x + CARD.padX, right: x + width - CARD.padX, y: top - CARD.header - CARD.sub });
}

/** After the last line of the name: a star for who hasn't answered, a tag for a vegetarian menu. */
function drawMarks(pdf: Pdf, guest: Guest, x: number, top: number): void {
  let markX = x;
  if (isPending(guest)) {
    text(pdf, "*", markX, { size: CARD.size, font: pdf.bold, color: COLORS.clay, top });
    markX += pdf.bold.widthOfTextAtSize("*", CARD.size) + 3;
  }
  if (guest.menu_type !== "vegetarian") return;
  pdf.page.drawRectangle({ x: markX, y: top - 9.5, width: vegWidth(pdf), height: 10, color: COLORS.lime });
  text(pdf, t("veg"), markX + 3, { size: CARD.tagSize, font: pdf.bold, color: COLORS.forest, top: top - 1.5 });
}

function drawGuest(pdf: Pdf, { guest, number, lines, diet }: CardGuest, x: number, top: number): void {
  const nameX = x + CARD.numberWidth;
  textRight(pdf, `${number}.`, nameX - 4, { size: CARD.size, color: COLORS.muted, top });
  lines.forEach((words, index) => text(pdf, words, nameX, { size: CARD.size, top: top - index * CARD.line }));
  const last = lines.length - 1;
  const nameEnd = nameX + pdf.regular.widthOfTextAtSize(itemAt(lines, last), CARD.size);
  drawMarks(pdf, guest, nameEnd + 3, top - last * CARD.line);
  diet.forEach((words, index) =>
    text(pdf, words, nameX, {
      size: CARD.dietSize,
      font: pdf.bold,
      color: COLORS.clay,
      top: top - lines.length * CARD.line - index * CARD.dietLine,
    }),
  );
}

function drawMenus(pdf: Pdf, menus: string[], { x, top, width }: CardPlace): void {
  if (!menus.length) return;
  const height = menusHeight(menus);
  pdf.page.drawRectangle({
    x: x + 0.5,
    y: top - height + 0.5,
    width: width - 1,
    height: height - 0.5,
    color: COLORS.soft,
  });
  line(pdf, { left: x, right: x + width, y: top });
  menus.forEach((words, index) =>
    text(pdf, words, x + CARD.padX, {
      size: CARD.menusSize,
      color: COLORS.muted,
      top: top - 5.5 - index * CARD.footerLine,
    }),
  );
}

export function drawCard(pdf: Pdf, card: Card, place: CardPlace): void {
  const { x, top, width } = place;
  const height = cardHeight(card);
  pdf.page.drawRectangle({
    x,
    y: top - height,
    width,
    height,
    color: COLORS.white,
    borderColor: COLORS.line,
    borderWidth: 0.75,
  });
  drawHead(pdf, card, place);
  let y = top - headHeight(card.first);
  for (const guest of card.guests) {
    drawGuest(pdf, guest, x + CARD.padX, y - 2);
    y -= guest.height;
  }
  drawMenus(pdf, card.menus, { x, top: y - CARD.padBottom, width });
}
