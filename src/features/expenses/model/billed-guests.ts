import { describePeople } from "@/features/seating/model/seating";
import { tn } from "@/shared/i18n";

import type { ExpenseReport } from "./expense-report";

/** Whom the restaurant's bill in the total is for, in words. */
export function billedGuests({ guestCount, confirmedCount, childrenCount }: ExpenseReport): string {
  const people = describePeople({ adults: confirmedCount, children: childrenCount, total: guestCount });
  return tn(
    guestCount,
    "One venue of each type is added: the restaurant charges menus and drinks for the {n} guest who replied yes ({people}); the church and City Hall add their fees.",
    "One venue of each type is added: the restaurant charges menus and drinks for the {n} guests who replied yes ({people}); the church and City Hall add their fees.",
    { people },
  );
}
