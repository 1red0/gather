import { choiceLabel } from "@/features/records/model/choices";
import { resource } from "@/features/records/model/resources";
import { TableSeats } from "@/shared/appearance/Look";
import type { SeatingTable } from "@/shared/domain/records";
import { t, tn } from "@/shared/i18n";
import { NavIcon } from "@/shared/ui/Icons";
import { MenuIcon } from "@/shared/ui/MenuIcon";

import type { GuestDrop } from "../../hooks/useGuestDrop";
import type { LoadedSeating } from "../../hooks/useSeating";
import { comingTo, wouldFit } from "../../model/picked-parties";
import { freeSeats, menuCounts, seatsFor, tableTitle, type MenuCounts } from "../../model/seating";
import { PartyList } from "./PartyList";

interface CardProps {
  table: SeatingTable;
  seating: LoadedSeating;
  canEdit: boolean;
  onEdit: (table: SeatingTable) => void;
}

const MenusInShort = ({ menus }: { menus: MenuCounts }) => {
  const children = menus.child + menus.childVegetarian;
  return (
    <span className="seat-table-menus">
      {" "}
      · {t("{n} standard", { n: menus.standard })}, {t("{n} vegetarian", { n: menus.vegetarian })}
      {children > 0 && `, ${tn(children, "{n} child", "{n} children")}`}
    </span>
  );
};

/** The table's name, menus and seats; on a phone it opens and closes the card. */
function CardHeading({
  table,
  menus,
  taken,
  open,
  onToggle,
}: {
  table: SeatingTable;
  menus: MenuCounts;
  taken: number;
  open: boolean;
  onToggle: () => void;
}) {
  const { capacity, notes } = table;
  return (
    <h2 className="seat-table-title">
      <button type="button" className="seat-table-heading" aria-expanded={open} onClick={onToggle}>
        <span>
          <strong className="seat-table-name">{tableTitle(table)}</strong>
          <span>
            {choiceLabel("table_type", table.table_type)}
            <MenusInShort menus={menus} />
          </span>
          {notes && (
            <span className="record-note" title={notes}>
              {notes}
            </span>
          )}
        </span>
        <strong className="seat-count" aria-label={t("{taken} of {capacity} seats taken", { taken, capacity })}>
          {taken}/{capacity}
        </strong>
        <span className="chevron" aria-hidden="true" />
      </button>
    </h2>
  );
}

const Menu = ({ kind, text }: { kind: "standard" | "vegetarian"; text: string }) => (
  <span className="menu-with-icon">
    <MenuIcon kind={kind} />
    {text}
  </span>
);

const Menus = ({ menus }: { menus: MenuCounts }) => (
  <span className="team-menus">
    <Menu kind="standard" text={`${menus.standard} ${t("standard")}`} />
    <Menu kind="vegetarian" text={`${menus.vegetarian} ${t("vegetarian")}`} />
    {menus.child > 0 && (
      <Menu kind="standard" text={tn(menus.child, "{n} children's standard menu", "{n} children's standard menus")} />
    )}
    {menus.childVegetarian > 0 && (
      <Menu
        kind="vegetarian"
        text={tn(menus.childVegetarian, "{n} children's vegetarian menu", "{n} children's vegetarian menus")}
      />
    )}
  </span>
);

function SeatHere({ table, seating: { guests, picked, busy, movePicked } }: CardProps) {
  if (!picked || !comingTo(picked.parties, table.id).length) return null;
  const isFull = !wouldFit(picked.parties, table.id, freeSeats(guests, table));
  return (
    <button
      className="button button-primary seat-here"
      type="button"
      disabled={busy || isFull}
      data-about-row
      // Whichever words it shows, it says of which table.
      aria-label={`${isFull ? t("No room") : t("Seat here")}: ${tableTitle(table)}`}
      onClick={() => movePicked(table.id)}
    >
      {isFull ? t("No room") : t("Seat here")}
    </button>
  );
}

const EditButtons = ({ table, seating, onEdit }: CardProps) => (
  <>
    <button
      className="action-button icon-action"
      type="button"
      title={resource("tables").phrases.edit}
      aria-label={`${t("Edit")}: ${tableTitle(table)}`}
      onClick={() => onEdit(table)}
    >
      <NavIcon name="edit" />
    </button>
    <button
      className="action-button icon-action delete"
      type="button"
      title={t("Delete")}
      aria-label={`${t("Delete")}: ${tableTitle(table)}`}
      onClick={() => seating.deleteTable(table)}
    >
      <NavIcon name="trash" />
    </button>
  </>
);

/** A table with who sits at it. Guests can be dropped on it. */
export function TableCard({
  drop,
  open,
  onToggle,
  ...card
}: CardProps & { drop: GuestDrop; open: boolean; onToggle: () => void }) {
  const { table, seating, canEdit } = card;
  const { id, capacity } = table;
  const place = `table-${id}`;
  const parties = seating.parties.filter(({ tableId }) => tableId === id);
  const guests = seating.guests.filter(({ table_id }) => table_id === id);
  const taken = seatsFor(guests);
  const menus = menuCounts(guests.filter(({ rsvp_status }) => rsvp_status !== "no"));
  const state = `${taken > capacity ? " is-over" : ""}${taken >= capacity ? " is-full" : ""}`;
  return (
    <article
      data-table={id}
      className={`seat-table type-${table.table_type}${open ? " is-open" : ""}${drop.over === place ? " is-drop-target" : ""}${state}`}
      {...drop.dropProps(place, id)}
    >
      <CardHeading table={table} menus={menus} taken={taken} open={open} onToggle={onToggle} />
      <TableSeats capacity={capacity} taken={taken} />
      <PartyList
        parties={parties}
        picked={seating.picked}
        onPick={seating.pickParty}
        canEdit={canEdit}
        empty={t("Empty table")}
      />
      <footer className="seat-table-footer">
        <Menus menus={menus} />
        <span className="seat-table-actions no-print">
          <SeatHere {...card} />
          {canEdit && <EditButtons {...card} />}
        </span>
      </footer>
    </article>
  );
}
