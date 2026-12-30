import type { Item } from "../model/room/items";
import { freeSeats } from "../model/seating";
import type { LoadedSeating } from "./useSeating";
import type { useSelectedItem } from "./useSelectedItem";

type Selection = ReturnType<typeof useSelectedItem>;

/** While a guest is picked, choosing a table with room for them seats them there; anything else opens as usual. */
export function seatByTap(seating: LoadedSeating, selection: Selection): Selection {
  const { selected: party, isSwapping, guests, tables, move, busy } = seating;
  const seatsAt = ({ type, id }: Item): boolean => {
    const table = type === "table" && tables.find((one) => one.id === id);
    if (!party || isSwapping || !table || party.tableId === id || freeSeats(guests, table) < party.seats) return false;
    if (!busy) move(party.holder.id, id);
    return true;
  };
  return {
    ...selection,
    toggle: (item, byKeyboard) => {
      if (!seatsAt(item)) selection.toggle(item, byKeyboard);
    },
  };
}
