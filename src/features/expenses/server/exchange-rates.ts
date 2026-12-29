/**
 * RON per euro from the National Bank of Romania (BNR). It publishes one rate
 * each banking day, just after 13:00, and none at weekends and on holidays,
 * when the last one stays in force. Every rate read is stored, so a past day
 * always gives the same figure.
 */
import { runAs } from "@/server/actor";
import type { DB } from "@/server/db";
import { FALLBACK_RATE, type ExchangeRate } from "@/shared/domain/currency";
import { todayInRomania } from "@/shared/domain/dates";
import { reportOutage } from "@/server/monitoring";

export interface DailyRate {
  date: string;
  rate: number;
}

const BNR = "https://curs.bnr.ro";
/** The last ten banking days. */
const RECENT = `${BNR}/nbrfxrates10days.xml`;
const yearFile = (year: number) => `${BNR}/files/xml/years/nbrfxrates${year}.xml`;
const ECB = "https://api.frankfurter.dev/v1/latest?base=EUR&symbols=RON";

const TIMEOUT_MS = 3_000;
/** How long an address is left alone after it was read, or failed. */
const RETRY_MS = 15 * 60_000;
/** Longer than any run of days without a rate; an older one is out of date. */
const MAX_AGE_DAYS = 10;

const addDays = (iso: string, days: number) => new Date(Date.parse(iso) + days * 86_400_000).toISOString().slice(0, 10);

/** The day itself, or the Friday before a weekend. */
function weekday(iso: string): string {
  const [SATURDAY, SUNDAY] = [6, 0];
  const day = new Date(iso).getUTCDay();
  if (day === SATURDAY) return addDays(iso, -1);
  if (day === SUNDAY) return addDays(iso, -2);
  return iso;
}

/** The euro's rate on each day of a BNR file. */
export function parseBnrRates(xml: string): DailyRate[] {
  return xml
    .split("<Cube ")
    .slice(1)
    .flatMap((cube) => {
      const date = /^date="(\d{4}-\d{2}-\d{2})"/.exec(cube)?.[1];
      const rate = Number(/<Rate currency="EUR">\s*([\d.]+)/.exec(cube)?.[1]);
      return date && rate > 0 ? [{ date, rate }] : [];
    });
}

const attempts = new Map<string, { at: number; result: Promise<unknown> }>();

/** Runs `read` at most once per RETRY_MS for each address; null when it fails. */
function occasionally<T>(url: string, read: (response: Response) => Promise<T>): Promise<T | null> {
  const last = attempts.get(url);
  if (last && Date.now() - last.at < RETRY_MS) return last.result as Promise<T | null>;
  const result = (async () => {
    const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return read(response);
  })().catch((error: unknown) => {
    reportOutage(`No exchange rates from ${url}`, error);
    return null;
  });
  attempts.set(url, { at: Date.now(), result });
  return result;
}

/** Stores the rates of a BNR file. */
async function load(db: DB, url: string): Promise<void> {
  await occasionally(url, async (response) => {
    const rates = parseBnrRates(await response.text());
    if (!rates.length) throw new Error("no euro rate in the file");
    // Not a change to the plan: it also runs when a view-only account asks.
    await runAs({ userId: null, name: "system" }, () =>
      db
        .insertInto("exchange_rates")
        .values(rates)
        .onConflict((conflict) => conflict.column("date").doNothing())
        .execute(),
    );
  });
}

async function stored(db: DB, day: string): Promise<DailyRate | null> {
  const row = await db
    .selectFrom("exchange_rates")
    .select(["date", "rate"])
    .where("date", "<=", day)
    .where("date", ">=", addDays(day, -MAX_AGE_DAYS))
    .orderBy("date", "desc")
    .limit(1)
    .executeTakeFirst();
  return row ?? null;
}

/**
 * The BNR rate in force on a day: that day's, or the last one before it. Null
 * when it can't be had. Call it before opening a transaction: it may have to
 * read BNR's files first.
 */
export async function rateOn(db: DB, isoDate: string): Promise<DailyRate | null> {
  const now = todayInRomania();
  const day = weekday(isoDate > now ? now : isoDate);
  const known = await stored(db, day);
  if (known?.date === day) return known;

  if (day >= addDays(now, -MAX_AGE_DAYS)) {
    await load(db, RECENT);
  } else {
    const year = Number(day.slice(0, 4));
    // The first days of January still use December's last rate.
    const years = day.slice(5) <= "01-10" ? [year - 1, year] : [year];
    for (const each of years) await load(db, yearFile(each));
  }
  return stored(db, day);
}

/** Today's rate for showing amounts: BNR's or, when it can't be reached, the European Central Bank's. */
export async function currentRate(db: DB): Promise<ExchangeRate> {
  const bnr = await rateOn(db, todayInRomania());
  if (bnr) return { ...bnr, source: "BNR" };
  const ecb = await occasionally(ECB, async (response): Promise<ExchangeRate> => {
    const data = (await response.json()) as { rates?: { RON?: unknown }; date?: unknown } | null;
    const rate = Number(data?.rates?.RON);
    if (!(rate > 0) || typeof data?.date !== "string") throw new Error("unexpected answer");
    return { rate, date: data.date, source: "ECB" };
  });
  return ecb ?? FALLBACK_RATE;
}
