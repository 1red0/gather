import type { Item } from "../model/room/items";
import { wouldFit } from "../model/picked-parties";
import { freeSeats } from "../model/seating";
import type { LoadedSeating } from "./useSeating";
import type { useSelectedItem } from "./useSelectedItem";

type Selection = ReturnType<typeof useSelectedItem>;

/** While guests are picked, choosing a table with room for all of them seats them there; anything else opens as usual. */
export function seatByTap(seating: LoadedSeating, selection: Selection): Selection {
  const { picked, guests, tables, movePicked, busy } = seating;
  const seatsAt = ({ type, id }: Item): boolean => {
    const table = type === "table" && tables.find((one) => one.id === id);
    if (!picked || picked.picking === "swap" || !table) return false;
    if (!wouldFit(picked.parties, id, freeSeats(guests, table))) return false;
    if (!busy) movePicked(id);
    return true;
  };
  return {
    ...selection,
    toggle: (item, byKeyboard) => {
      if (!seatsAt(item)) selection.toggle(item, byKeyboard);
    },
  };
}
