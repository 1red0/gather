/** What can be changed for several guests at once, as the options of one select. */
import { choices } from "@/features/records/model/choices";
import { freeSeats, tableTitle } from "@/features/seating/model/seating";
import type { Guest, SeatingTable } from "@/shared/domain/records";
import type { PickedChange } from "@/shared/domain/schemas/picked-guests";
import { t, tn } from "@/shared/i18n";

export interface ChangeOption {
  label: string;
  /** What the message says once it is done. */
  said: string;
  change: unknown;
}
export interface ChangeGroup {
  label: string;
  options: ChangeOption[];
}

/** A fixed list, without the values that only the couple and godparents have. */
function listGroup(field: "rsvp_status" | "guest_type" | "guest_side", label: string): ChangeGroup {
  const options = choices(field)
    .filter(([value]) => !(field === "guest_type" ? ["godparent", "bride", "groom"] : ["none"]).includes(value))
    .map(([value, name]) => ({ label: name, said: name, change: { [field]: value } }));
  return { label, options };
}

function ceremonyGroup(field: "attends_church" | "attends_city_hall", label: string): ChangeGroup {
  const option = (attends: boolean, name: string) => ({
    label: name,
    said: `${label}, ${name.toLowerCase()}`,
    change: { [field]: attends },
  });
  return { label, options: [option(true, t("Comes too")), option(false, t("Doesn't come"))] };
}

/** The couple's table is only for them and the godparents. */
const tableGroup = (tables: SeatingTable[], guests: Guest[]): ChangeGroup => ({
  label: t("Table"),
  options: [
    ...tables
      .filter(({ table_type }) => table_type !== "wedding_party")
      .map((table) => {
        const free = Math.max(0, freeSeats(guests, table));
        return {
          label: `${tableTitle(table)} · ${tn(free, "{n} free seat", "{n} free seats")}`,
          said: tableTitle(table),
          change: { table_id: table.id } satisfies PickedChange,
        };
      }),
    { label: t("Unassigned"), said: t("Unassigned"), change: { table_id: null } satisfies PickedChange },
  ],
});

export const changeGroups = (tables: SeatingTable[], guests: Guest[]): ChangeGroup[] => [
  listGroup("rsvp_status", t("RSVP")),
  listGroup("guest_side", t("Side")),
  listGroup("guest_type", t("Type")),
  tableGroup(tables, guests),
  ceremonyGroup("attends_church", t("Church")),
  ceremonyGroup("attends_city_hall", t("City Hall")),
];
