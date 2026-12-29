import { DEFAULT_TABLE_CAPACITY } from "@/features/seating/model/table-seats";

import { choices } from "../choices";
import type { FormRules, Subject } from "./form-state";
import type { Values } from "./values";

/** There is one table of the parents and one of the wedding party, which is always table 1. */
export function tableRules({ record, records }: Subject, values: Values): Partial<FormRules> {
  const isTaken = (type: string) => records.some((table) => table.table_type === type && table.id !== record?.id);
  return {
    locked: values.table_type === "wedding_party" ? ["table_number"] : [],
    choices: {
      table_type: choices("table_type").filter(
        ([type]) => type === "guests" || record?.table_type === type || !isTaken(type),
      ),
    },
  };
}

/**
 * Picking a table type suggests its usual number of seats; the wedding party
 * table is always table 1, and leaving it frees that number.
 */
export function followTable(values: Values, before: Values): Values {
  const type = String(values.table_type);
  const usual = Object.entries(DEFAULT_TABLE_CAPACITY).find(([key]) => key === type)?.[1];
  const next = { ...values, capacity: usual === undefined ? before.capacity : String(usual) };
  if (type === "wedding_party") return { ...next, table_number: "1" };
  return before.table_type === "wedding_party" ? { ...next, table_number: "" } : next;
}
