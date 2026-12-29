import { NavIcon } from "@/shared/ui/Icons";
import { PlaceIcon } from "@/shared/ui/PlaceIcon";

import type { CalendarItem } from "../model/calendar";

const KIND_ICON = { task: "tasks", due: "clock", paid: "check" } as const;

/** The drawing for what an item is; the wedding's places have their own. */
export function CalendarIcon({ item }: { item: CalendarItem }) {
  if (item.kind !== "event") return <NavIcon name={KIND_ICON[item.kind]} />;
  if (!item.moment || item.moment === "deadline") return <NavIcon name="invitations" />;
  return <PlaceIcon kind={item.moment} bare />;
}
