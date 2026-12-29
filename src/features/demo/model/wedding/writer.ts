/** What the parts of the invented wedding are written with. */
import type { ApiRecord } from "@/shared/client/api";
import type { Lang } from "@/shared/i18n";

import { BLANK, DEMO_RATE, type DemoRow, type DemoRows, type DemoTable } from "../blank-rows";
import { dayFromNow } from "../dates";

type DemoPayment = [daysAgo: number, amount: number, currency?: "RON" | "EUR"];

export interface WeddingWriter {
  rows: DemoRows;
  /** Adds a row with these fields; the others start as in a new one. */
  add: <Name extends DemoTable>(table: Name, values: Record<string, unknown>) => DemoRow<Name>;
  /** What the couple wrote, in the visitor's language. */
  say: (ro: string, en: string) => string;
  /** Payments already made. */
  paid: (...list: DemoPayment[]) => ApiRecord[];
}

const emptyRows = () => Object.fromEntries(Object.keys(BLANK).map((table) => [table, []])) as unknown as DemoRows;

export function weddingWriter(lang: Lang): WeddingWriter {
  const rows = emptyRows();
  let payments = 0;
  return {
    rows,
    add: (table, values) => {
      const row = { id: rows[table].length + 1, ...structuredClone(BLANK[table]), ...values } as DemoRow<typeof table>;
      (rows[table] as ApiRecord[]).push(row);
      return row;
    },
    say: (ro, en) => (lang === "ro" ? ro : en),
    paid: (...list) =>
      list.map(([daysAgo, amount, currency = "RON"]) => ({
        id: ++payments,
        paid_on: dayFromNow(-daysAgo),
        amount,
        currency,
        rate: DEMO_RATE,
        note: null,
      })),
  };
}

/** An invented supplier's email and site. */
export const contact = (name: string) => ({
  contact_email: `${name}@example.com`,
  contact_website: `https://${name}.example.com`,
});
