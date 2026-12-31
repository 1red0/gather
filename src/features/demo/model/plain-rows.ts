/** The demo's lists without rules of their own: vendors, expenses and tasks. */
import { refuse } from "@/shared/errors";
import type { ApiRecord } from "@/shared/client/api";
import type { PaidTable } from "@/shared/domain/enums";
import { addsUnpricedPayment, addsUnpricedPlan } from "@/shared/domain/price";

import { DEMO_RATE } from "./blank-rows";
import type { DemoList } from "./demo-lists";
import { change, get, newRow, nextId, put, type DemoStore, type Values } from "./store";

const RATE_OF_DAY = { rate_on: "rate", rest_rate_on: "rest_rate" };

/** The rates the server would look up: every past day has the demo's one, today has none of its own. */
const ratesFor = (body: Values): Values =>
  Object.fromEntries(
    Object.entries(RATE_OF_DAY)
      .filter(([day]) => day in body)
      .map(([day, rate]) => [rate, body[day] && body[day] !== "today" ? DEMO_RATE : null]),
  );

const savedPayments = (store: DemoStore, payments: Values[]) =>
  payments.map((payment) => ({ note: null, ...payment, id: payment.id ?? nextId(store), rate: DEMO_RATE }));

/** Changes a row, or adds one when there is no id. */
export function saveRow(store: DemoStore, { table, describe }: DemoList, id: number | null, body: Values): ApiRecord {
  const isNew = id === null;
  const row: ApiRecord = isNew ? newRow(store, table, {}) : get(store, table, id);
  const payments = Array.isArray(body.payments) ? (body.payments as Values[]) : null;
  const after = { ...row, ...body };
  if (
    addsUnpricedPayment(table as PaidTable, after, payments ?? []) ||
    addsUnpricedPlan(table as PaidTable, row, after)
  )
    throw refuse(422, "priceNeeded");
  const values = {
    ...body,
    ...(payments && { payments: savedPayments(store, payments) }),
    ...ratesFor(body),
  };
  change(store, {
    action: isNew ? "create" : "update",
    summary: () => `${isNew ? "Added" : "Edited"} ${describe(row)}`,
    refs: [[table, row.id]],
    work: () => {
      Object.assign(row, values);
      if (isNew) put(store, [table, row.id], row);
    },
  });
  return row;
}

/** Several tasks as one change. */
export function addTasks(store: DemoStore, { tasks }: Values) {
  const rows = (tasks as Values[]).map((task) => newRow(store, "tasks", task));
  const change_id = change(store, {
    action: "create",
    summary: `Added ${rows.length} ${rows.length === 1 ? "task" : "tasks"}`,
    refs: rows.map(({ id }) => ["tasks", id]),
    work: () => rows.forEach((row) => put(store, ["tasks", row.id], row)),
  });
  return { added: rows.length, change_id };
}

export function deleteRow(store: DemoStore, { table, describe }: DemoList, id: number) {
  change(store, {
    action: "delete",
    summary: `Deleted ${describe(get(store, table, id))}`,
    refs: [[table, id]],
    work: () => put(store, [table, id], null),
  });
  return { ok: true };
}
