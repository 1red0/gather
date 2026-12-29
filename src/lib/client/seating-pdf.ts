/**
 * The seating plan as a PDF file, laid out for A4 paper in the app's look:
 * a summary, one card per occupied table (numbered guests, vegetarian menus,
 * who has not replied yet), who still has no table, and an A–Z list of
 * guests with their table for finding a seat at the venue.
 *
 * Built in the browser with pdf-lib from the same guests and tables the
 * Seating page shows, in the chosen language.
 */
import { degrees } from "pdf-lib";
import type { ApiRecord } from "@/lib/client/api";
import { choiceLabel } from "@/lib/client/resources";
import { compareTables } from "@/lib/domain/enums";
import {
  buildParties,
  childrenOf,
  describeChildMenus,
  menuCounts,
  seatsFor,
  tableNumber,
  tableTitle as seatingTableTitle,
  type Party,
} from "@/lib/client/seating";
import { locale, t, tn } from "@/lib/i18n";
import type { PaletteColor } from "@/lib/palette";

import {
  chairOffsets,
  featureName,
  isUnlabelled,
  layoutTables,
  placePoint,
  roomFor,
  tableSize,
  TABLE_TYPE_COLORS,
  type PlanTable,
  type Point,
  type RoomPlanData,
} from "./room-plan";

import {
  CONTENT_BOTTOM,
  CONTENT_WIDTH,
  COLORS,
  MARGIN,
  clean,
  createPdf,
  hex,
  downloadPdfFile,
  loadPdfAssets,
  type PdfAssets,
  type PdfWriter,
  paletteColor,
} from "./pdf-kit";

export interface SeatingPdfInput {
  tables: ApiRecord[];
  guests: ApiRecord[];
  /** "Saturday, 12 September 2027 at 17:00 · Restaurant, Street 1", when known. */
  eventLine?: string | null;
  /** YYYY-MM-DD. */
  generatedOn: string;
  /** The room plan; left out, the PDF has no plan page. */
  room?: RoomPlanData | null;
}

export interface SeatedTable {
  table: ApiRecord;
  title: string;
  guests: ApiRecord[];
}

/** What the PDF shows: who sits where, leaving out guests who declined. */
export function seatingSummary(tables: ApiRecord[], guests: ApiRecord[]) {
  const parties = buildParties(guests);
  const attending = (party: Party) => party.members.filter((member) => member.rsvp_status !== "no");
  const seated: SeatedTable[] = [...tables]
    .sort(compareTables)
    .map((table) => ({
      table,
      title: tableTitle(table),
      guests: parties.filter((party) => party.tableId === table.id).flatMap(attending),
    }))
    .filter((entry) => entry.guests.length > 0);
  const unseated = parties.filter((party) => party.tableId == null && !party.declined).flatMap(attending);
  return { seated, unseated };
}

const tableTitle = (table: ApiRecord) => seatingTableTitle(table, table.name ? clean(String(table.name)) : null);

const isVeg = (guest: ApiRecord) => guest.menu_type === "vegetarian";
const isPending = (guest: ApiRecord) => guest.rsvp_status === "pending";
/** The menus a table needs, its children's included. */
const menus = (guests: ApiRecord[]) => {
  const counts = menuCounts(guests);
  const text = t("{standard} standard, {veg} vegetarian menus", { standard: counts.standard, veg: counts.vegetarian });
  const children = [
    counts.child > 0 ? tn(counts.child, "{n} children's standard menu", "{n} children's standard menus") : null,
    counts.childVegetarian > 0
      ? tn(counts.childVegetarian, "{n} children's vegetarian menu", "{n} children's vegetarian menus")
      : null,
  ].filter(Boolean);
  return [text, ...children].join(", ");
};
/** The guest's name, with the children who come with them (they have no name on the list). */
const nameWithChildren = (guest: ApiRecord) => {
  const children = childrenOf(guest);
  return children > 0
    ? `${clean(guest.name)} + ${tn(children, "{n} child", "{n} children")} (${describeChildMenus(guest)})`
    : clean(guest.name);
};
const capitalize = (text: string) => text.charAt(0).toLocaleUpperCase(locale()) + text.slice(1);

/**
 * Places blocks in side-by-side columns and moves on to a new page when they
 * are full. In order (the A–Z list) a column is filled before the next one,
 * so it reads down; balanced (the table cards) each block goes into the
 * column with the most room left, so cards sit side by side by number.
 */
class ColumnFlow {
  column = 0;
  top: number;
  /** Where the next block starts in each column. */
  ys: number[];
  /** The lowest point used on the current page. */
  lowest: number;
  readonly width: number;

  constructor(
    readonly w: PdfWriter,
    readonly options: { columns: number; gap: number; balanced: boolean },
  ) {
    this.top = this.lowest = w.y;
    this.ys = Array.from({ length: options.columns }, () => w.y);
    this.width = (CONTENT_WIDTH - options.gap * (options.columns - 1)) / options.columns;
  }

  get x() {
    return MARGIN + this.column * (this.width + this.options.gap);
  }

  /** Room left in this column. */
  get space() {
    return this.ys[this.column] - CONTENT_BOTTOM;
  }

  get atTop() {
    return this.ys[this.column] === this.top;
  }

  /** Balanced: moves to the column with the most room left. */
  pick() {
    if (!this.options.balanced) return;
    this.column = this.ys.indexOf(Math.max(...this.ys));
  }

  /** Reserves `height` points; returns the top of the block. */
  take(height: number) {
    const top = this.ys[this.column];
    this.ys[this.column] -= height;
    this.lowest = Math.min(this.lowest, this.ys[this.column]);
    return top;
  }

  newPage() {
    this.w.newPage();
    this.top = this.lowest = this.w.y;
    this.ys = this.ys.map(() => this.w.y);
    this.column = 0;
  }

  /** Closes this column and moves on: the next one, or a new page. */
  next() {
    this.ys[this.column] = CONTENT_BOTTOM;
    if (this.options.balanced) this.pick();
    else this.column++;
    if (this.column >= this.options.columns || this.space <= 0) this.newPage();
  }

  /** Continues the page below the lowest block. */
  finish() {
    this.w.y = this.lowest;
  }
}

// Table card measurements, in points.
const CARD = {
  header: 24,
  sub: 15,
  padTop: 5,
  padBottom: 6,
  footer: 18,
  footerLine: 9.5,
  line: 12.5,
  size: 9,
  numberWidth: 18,
  padX: 9,
  gap: 10,
};

function drawTableCards(w: PdfWriter, seated: SeatedTable[]) {
  const flow = new ColumnFlow(w, { columns: 2, gap: 14, balanced: true });
  const { regular, bold } = w;
  const tagSize = 6.5;
  const vegWidth = bold.widthOfTextAtSize(t("veg"), tagSize) + 6;
  const nameWidth = flow.width - CARD.padX * 2 - CARD.numberWidth - vegWidth - 14;

  for (const entry of seated) {
    const capacity = Number(entry.table.capacity);
    const rows = entry.guests.map((guest, index) => {
      const lines = w.wrap(nameWithChildren(guest), regular, CARD.size, nameWidth);
      return { guest, number: index + 1, lines, height: lines.length * CARD.line };
    });
    const menuLines = w.wrap(menus(entry.guests), regular, 7.5, flow.width - CARD.padX * 2);
    const footer = CARD.footer + (menuLines.length - 1) * CARD.footerLine;
    const sum = (from: number, to: number) => rows.slice(from, to).reduce((total, row) => total + row.height, 0);

    let start = 0;
    let first = true;
    while (start < rows.length) {
      flow.pick();
      const head = CARD.header + (first ? CARD.sub : 0) + CARD.padTop;
      const whole = head + sum(start, rows.length) + CARD.padBottom + footer;
      let end = rows.length;
      if (whole > flow.space) {
        // A card that does not fit moves whole to a new page, never split or beside it.
        if (!flow.atTop) {
          flow.newPage();
          continue;
        }
        // Only a card taller than a whole column is split, keeping at least one guest with the footer.
        end = start;
        while (end < rows.length - 1 && head + sum(start, end + 1) + CARD.padBottom <= flow.space) end++;
        end = Math.max(end, start + 1);
      }
      const last = end === rows.length;
      const height = head + sum(start, end) + CARD.padBottom + (last ? footer : 0);
      const top = flow.take(height);
      const x = flow.x;
      const right = x + flow.width;
      const page = w.page;

      page.drawRectangle({
        x,
        y: top - height,
        width: flow.width,
        height,
        color: COLORS.white,
        borderColor: COLORS.line,
        borderWidth: 0.75,
      });
      const special = TABLE_TYPE_COLORS[String(entry.table.table_type)];
      page.drawRectangle({
        x,
        y: top - CARD.header,
        width: flow.width,
        height: CARD.header,
        color: special ? hex(special.stroke) : COLORS.forest,
      });
      const taken = seatsFor(entry.guests);
      const count = `${taken}/${capacity}`;
      const countWidth = bold.widthOfTextAtSize(count, 10);
      const title = first ? entry.title : t("{table} (continued)", { table: entry.title });
      const titleLine = w.wrap(title, bold, 10, flow.width - CARD.padX * 2 - countWidth - 10)[0];
      w.text(titleLine, x + CARD.padX, 10, { font: bold, color: COLORS.white, top: top - 7 });
      w.textRight(count, right - CARD.padX, 10, {
        font: bold,
        color: taken > capacity && !special ? COLORS.coral : special ? COLORS.white : COLORS.lime,
        top: top - 7,
      });
      let y = top - CARD.header;
      if (first) {
        w.text(choiceLabel("table_type", entry.table.table_type), x + CARD.padX, 7.5, {
          color: COLORS.muted,
          top: y - 5,
        });
        y -= CARD.sub;
        page.drawLine({
          start: { x: x + CARD.padX, y },
          end: { x: right - CARD.padX, y },
          thickness: 0.5,
          color: COLORS.line,
        });
      }
      y -= CARD.padTop;

      for (const row of rows.slice(start, end)) {
        w.textRight(`${row.number}.`, x + CARD.padX + CARD.numberWidth - 4, CARD.size, {
          color: COLORS.muted,
          top: y - 2,
        });
        const nameX = x + CARD.padX + CARD.numberWidth;
        row.lines.forEach((line, index) => w.text(line, nameX, CARD.size, { top: y - 2 - index * CARD.line }));
        // Marks after the last line of the name.
        let markX = nameX + regular.widthOfTextAtSize(row.lines[row.lines.length - 1], CARD.size) + 3;
        const markTop = y - 2 - (row.lines.length - 1) * CARD.line;
        if (isPending(row.guest)) {
          w.text("*", markX, CARD.size, { font: bold, color: COLORS.clay, top: markTop });
          markX += bold.widthOfTextAtSize("*", CARD.size) + 3;
        }
        if (isVeg(row.guest)) {
          page.drawRectangle({ x: markX, y: markTop - 9.5, width: vegWidth, height: 10, color: COLORS.lime });
          w.text(t("veg"), markX + 3, tagSize, { font: bold, color: COLORS.forest, top: markTop - 1.5 });
        }
        y -= row.height;
      }
      y -= CARD.padBottom;

      if (last) {
        page.drawRectangle({
          x: x + 0.5,
          y: y - footer + 0.5,
          width: flow.width - 1,
          height: footer - 0.5,
          color: COLORS.soft,
        });
        page.drawLine({ start: { x, y }, end: { x: right, y }, thickness: 0.5, color: COLORS.line });
        menuLines.forEach((line, index) =>
          w.text(line, x + CARD.padX, 7.5, { color: COLORS.muted, top: y - 5.5 - index * CARD.footerLine }),
        );
      }
      flow.take(CARD.gap);
      start = end;
      first = false;
      if (!last) flow.next();
    }
  }
  flow.finish();
}

/** Every seated guest by name, with their table: for finding a seat at the venue. */
function drawGuestIndex(w: PdfWriter, seated: SeatedTable[]) {
  const collator = new Intl.Collator(locale());
  const entries = seated
    .flatMap((entry) =>
      entry.guests.map((guest) => ({
        name: clean(guest.name),
        table: t("Table {id}", { id: tableNumber(entry.table) }),
      })),
    )
    .sort((a, b) => collator.compare(a.name, b.name));
  const flow = new ColumnFlow(w, { columns: 3, gap: 16, balanced: false });
  const size = 8.5;
  const lineHeight = 11;
  for (const entry of entries) {
    const tableWidth = w.bold.widthOfTextAtSize(entry.table, size);
    const lines = w.wrap(entry.name, w.regular, size, flow.width - tableWidth - 12);
    const height = lines.length * lineHeight + 6;
    if (height > flow.space) flow.next();
    const top = flow.take(height);
    lines.forEach((line, index) => w.text(line, flow.x, size, { top: top - 3 - index * lineHeight }));
    w.textRight(entry.table, flow.x + flow.width, size, { font: w.bold, color: COLORS.forest, top: top - 3 });
    w.page.drawLine({
      start: { x: flow.x, y: top - height },
      end: { x: flow.x + flow.width, y: top - height },
      thickness: 0.4,
      color: COLORS.line,
    });
  }
  flow.finish();
}

/** A rectangle turned about its centre, as an SVG path in plan metres. */
function turnedRectPath(center: Point, width: number, depth: number, rotation: number): string {
  const corners = [
    { x: -width / 2, y: -depth / 2 },
    { x: width / 2, y: -depth / 2 },
    { x: width / 2, y: depth / 2 },
    { x: -width / 2, y: depth / 2 },
  ].map((corner) => placePoint(center, corner, rotation));
  return `M ${corners.map((corner) => `${corner.x} ${corner.y}`).join(" L ")} Z`;
}

const FEATURE_FILL: Record<string, PaletteColor> = {
  dance_floor: "room-dance",
  stage: "room-stage",
  dj: "room-stage",
  bar: "room-bar",
  buffet: "room-bar",
  cake: "room-cake",
  candy_bar: "room-candy",
  salt_bar: "room-salt",
  gentlemens_corner: "room-gents",
  photo_corner: "room-photo",
  entrance: "surface",
  wall: "forest",
};

/**
 * The room seen from above, as on the Tables & seating page: walls, a metre
 * grid, the dance floor and other items, and every table with its chairs
 * (taken chairs filled) and its number, matching the table cards.
 */
function drawRoomPlan(w: PdfWriter, tables: ApiRecord[], guests: ApiRecord[], data: RoomPlanData) {
  const planTables = tables as unknown as PlanTable[];
  const room = roomFor(data, planTables);
  const positions = layoutTables(planTables, room, data.features);
  const pad = 14;
  // As large as the width and the rest of the page allow (the heading made sure enough is left).
  const scale = Math.min(
    (CONTENT_WIDTH - pad * 2) / room.width,
    Math.max(40, w.y - CONTENT_BOTTOM - 20 - pad * 2) / room.length,
  );
  const width = room.width * scale;
  const height = room.length * scale;
  const left = MARGIN + (CONTENT_WIDTH - width) / 2;
  const top = w.y - pad;
  const page = w.page;
  const px = (point: Point) => ({ x: left + point.x * scale, y: top - point.y * scale });

  page.drawRectangle({ x: left, y: top - height, width, height, color: paletteColor("room-floor") });
  const step = scale < 8 ? 5 : 1;
  for (let x = step; x < room.width; x += step)
    page.drawLine({ start: px({ x, y: 0 }), end: px({ x, y: room.length }), thickness: 0.3, color: COLORS.line });
  for (let y = step; y < room.length; y += step)
    page.drawLine({ start: px({ x: 0, y }), end: px({ x: room.width, y }), thickness: 0.3, color: COLORS.line });
  page.drawRectangle({ x: left, y: top - height, width, height, borderColor: COLORS.forest, borderWidth: 1.5 });
  const sizeLabel = `${formatMetres(room.width)} × ${formatMetres(room.length)} m`;
  w.textRight(sizeLabel, left + width, 7, { color: COLORS.muted, top: top - height - 4 });

  for (const feature of data.features) {
    page.drawSvgPath(turnedRectPath(feature, feature.width, feature.length, feature.rotation), {
      x: left,
      y: top,
      scale,
      color: paletteColor(FEATURE_FILL[feature.kind] ?? "room-item"),
      borderColor: feature.kind === "wall" ? COLORS.forest : paletteColor("room-item-line"),
      borderWidth: 0.8 / scale,
    });
    if (isUnlabelled(feature.kind)) continue;
    // The label, on as many lines as it needs, as large as the item allows.
    const name = clean(featureName(feature));
    const turned = feature.rotation % 180 === 90;
    const across = (turned ? feature.length : feature.width) * scale - 4;
    const deep = (turned ? feature.width : feature.length) * scale - 2;
    // A tall, thin item (a bar along a wall) gets its name on one line up its length, like the screen.
    if (deep > across * 1.6 && across < 24) {
      let size = Math.min(8, across * 0.8);
      let text = name;
      while (size > 4.5 && w.bold.widthOfTextAtSize(text, size) > deep) size -= 0.5;
      while (text.length > 2 && w.bold.widthOfTextAtSize(text, size) > deep) text = `${text.slice(0, -2).trimEnd()}…`;
      if (size >= 4 && w.bold.widthOfTextAtSize(text, size) <= deep) {
        const center = px(feature);
        page.drawText(text, {
          x: center.x + size * 0.36,
          y: center.y - w.bold.widthOfTextAtSize(text, size) / 2,
          size,
          font: w.bold,
          color: COLORS.ink,
          rotate: degrees(90),
        });
      }
      continue;
    }
    let size = 8;
    let lines = w.wrap(name, w.bold, size, Math.max(10, across));
    while (
      size > 4.5 &&
      (lines.length * size * 1.2 > deep || lines.some((line) => w.bold.widthOfTextAtSize(line, size) > across))
    ) {
      size -= 0.5;
      lines = w.wrap(name, w.bold, size, Math.max(10, across));
    }
    const center = px(feature);
    const labelTop = center.y + (lines.length * size * 1.2) / 2;
    lines.forEach((line, index) =>
      w.text(line, center.x - w.bold.widthOfTextAtSize(line, size) / 2, size, {
        font: w.bold,
        color: COLORS.ink,
        top: labelTop - index * size * 1.2,
      }),
    );
  }

  for (const table of tables) {
    const plan = table as unknown as PlanTable;
    const at = positions.get(table.id);
    if (!at) continue;
    const rotation = Number(table.plan_rotation ?? 0);
    // As on the table cards: guests who declined are left out.
    const taken = seatsFor(guests.filter((guest) => guest.table_id === table.id && guest.rsvp_status !== "no"));
    const chairRadius = Math.max(1, 0.21 * scale);
    chairOffsets(plan).forEach((offset, index) => {
      const chair = px(placePoint(at, offset, rotation));
      page.drawCircle({
        x: chair.x,
        y: chair.y,
        size: chairRadius,
        color: index < taken ? COLORS.leaf : COLORS.white,
        borderColor: index < taken ? COLORS.leaf : paletteColor("room-chair-line"),
        borderWidth: 0.5,
      });
    });
    const { shape, width: tableWidth, depth } = tableSize(plan);
    const center = px(at);
    const special = TABLE_TYPE_COLORS[String(table.table_type)];
    const fill = special ? hex(special.fill) : COLORS.white;
    const stroke = special ? hex(special.stroke) : COLORS.forest;
    if (shape === "round") {
      page.drawCircle({
        x: center.x,
        y: center.y,
        size: (tableWidth / 2) * scale,
        color: fill,
        borderColor: stroke,
        borderWidth: 1,
      });
    } else {
      page.drawSvgPath(turnedRectPath(at, tableWidth, depth, rotation), {
        x: left,
        y: top,
        scale,
        color: fill,
        borderColor: stroke,
        borderWidth: 1 / scale,
      });
    }
    const number = String(tableNumber(table));
    const count = `${taken}/${table.capacity}`;
    // Like the screen: the seat count only where it fits inside the table, and readable.
    if (shape === "round") {
      const diameter = tableWidth * scale;
      const withCount = diameter >= 24;
      const size = Math.max(6, Math.min(11, diameter * (withCount ? 0.36 : 0.5)));
      const small = size * 0.62;
      // Digits are about 0.72 em tall: a lone number centres with its top 0.64 em above the middle.
      const block = withCount ? size + small + 1 : size * 1.28;
      w.text(number, center.x - w.bold.widthOfTextAtSize(number, size) / 2, size, {
        font: w.bold,
        color: stroke,
        top: center.y + block / 2,
      });
      if (withCount) {
        w.text(count, center.x - w.regular.widthOfTextAtSize(count, small) / 2, small, {
          color: taken > Number(table.capacity) ? COLORS.coral : COLORS.muted,
          top: center.y + block / 2 - size - 1,
        });
      }
    } else {
      const size = Math.max(6, Math.min(10, depth * scale * 0.6));
      const full = `${number}  ${count}`;
      const label = w.bold.widthOfTextAtSize(full, size) <= tableWidth * scale * 0.92 ? full : number;
      w.text(label, center.x - w.bold.widthOfTextAtSize(label, size) / 2, size, {
        font: w.bold,
        color: stroke,
        top: center.y + size * 0.64,
      });
    }
  }
  w.y = top - height - 12;
  w.text(t("Filled chairs are taken seats. Table numbers match the table cards on the next pages."), MARGIN, 7.5, {
    color: COLORS.muted,
  });
  w.y -= 16;
}

/** Every table as a small tile (its colour, title and seats taken), four to a row, for the first page. */
function drawTableOverview(w: PdfWriter, tables: ApiRecord[], seated: SeatedTable[]) {
  const columns = 4;
  const gap = 8;
  const height = 34;
  const width = (CONTENT_WIDTH - gap * (columns - 1)) / columns;
  const taken = new Map(seated.map((entry) => [entry.table.id, seatsFor(entry.guests)]));
  [...tables].sort(compareTables).forEach((table, index) => {
    const column = index % columns;
    if (column === 0) {
      if (index > 0) w.y -= height + gap;
      w.ensure(height);
    }
    const x = MARGIN + column * (width + gap);
    const special = TABLE_TYPE_COLORS[String(table.table_type)];
    const seats = taken.get(table.id) ?? 0;
    const capacity = Number(table.capacity);
    w.page.drawRectangle({
      x,
      y: w.y - height,
      width,
      height,
      color: COLORS.soft,
      borderColor: COLORS.line,
      borderWidth: 0.5,
    });
    w.page.drawRectangle({
      x,
      y: w.y - height,
      width: 3,
      height,
      color: special ? hex(special.stroke) : COLORS.forest,
    });
    w.text(w.wrap(tableTitle(table), w.bold, 8.5, width - 16)[0], x + 9, 8.5, { font: w.bold, top: w.y - 7 });
    w.text(t("{taken}/{capacity} seats taken", { taken: seats, capacity }), x + 9, 7.5, {
      color: seats > capacity ? COLORS.coral : COLORS.muted,
      top: w.y - 21,
    });
  });
  w.y -= height + gap;
}

const formatMetres = (value: number) => new Intl.NumberFormat(locale(), { maximumFractionDigits: 2 }).format(value);

/** The PDF file's bytes. */
export async function buildSeatingPdf(input: SeatingPdfInput, fonts: PdfAssets): Promise<Uint8Array> {
  const title = t("Seating plan");
  const w = await createPdf(title, fonts);
  const { seated, unseated } = seatingSummary(input.tables, input.guests);
  const seatedGuests = seated.flatMap((entry) => entry.guests);

  w.titleBlock(
    title,
    input.generatedOn,
    input.eventLine ? [{ text: capitalize(clean(input.eventLine)), size: 10, strong: true }] : [],
  );

  const emptyTables = input.tables.length - seated.length;
  w.stats([
    { label: t("Guests seated"), value: String(seatedGuests.length), note: menus(seatedGuests) },
    {
      label: t("Tables in use"),
      value: t("{used} of {total}", { used: seated.length, total: input.tables.length }),
      note: emptyTables > 0 ? tn(emptyTables, "{n} empty table", "{n} empty tables") : undefined,
    },
    { label: t("Without a table"), value: String(unseated.length), note: t("Coming or not replied yet") },
  ]);

  // The first page: the summary, the menus, every table at a glance and who still has no table.
  const coming = [...seatedGuests, ...unseated];
  const counts = menuCounts(coming);
  const pending = coming.filter(isPending).length;
  w.stats([
    { label: t("Standard menus"), value: String(counts.standard) },
    { label: t("Vegetarian menus"), value: String(counts.vegetarian) },
    { label: t("Children's menus"), value: String(counts.child + counts.childVegetarian) },
    { label: t("Awaiting reply"), value: String(pending), note: pending ? t("marked * in this plan") : undefined },
  ]);
  if (input.tables.length) {
    w.section(t("AT A GLANCE"), t("Tables at a glance"), { samePage: true });
    drawTableOverview(w, input.tables, seated);
  }
  if (unseated.length) {
    w.section(t("STILL TO SEAT"), `${t("Without a table")} (${unseated.length})`, { samePage: true });
    w.paragraph(
      unseated.map((guest) => `${nameWithChildren(guest)}${isPending(guest) ? " *" : ""}`).join(", "),
      9,
      COLORS.ink,
    );
  }

  if (input.room && input.tables.length) {
    // A page of its own, as large as the page allows.
    w.section(t("FROM ABOVE"), t("Room plan"));
    drawRoomPlan(w, input.tables, input.guests, input.room);
  }

  w.section(t("AT THE TABLES"), t("Tables"));
  if (seated.length) {
    drawTableCards(w, seated);
  } else {
    w.paragraph(input.tables.length ? t("No one is seated yet.") : t("No tables yet"), 9);
  }
  if (coming.some(isPending)) {
    w.y -= 2;
    w.paragraph(`* ${t("has not replied yet")}`, 7.5);
  }

  if (seatedGuests.length) {
    w.section(t("FIND A SEAT"), t("Guests A to Z"));
    drawGuestIndex(w, seated);
  }

  w.footers(`Gather · ${title}`);
  return w.doc.save();
}

/** Builds the PDF and saves it through the browser's download. */
export async function downloadSeatingPdf(input: SeatingPdfInput): Promise<void> {
  const bytes = await buildSeatingPdf(input, await loadPdfAssets());
  await downloadPdfFile(bytes, t("seating-plan-{date}.pdf", { date: input.generatedOn }));
}
