import { matchesSearch } from "@/features/guests/model/guest-search";
import { daysUntil } from "@/shared/client/format";
import { addDays } from "@/shared/domain/dates";
import type { OwnWeddingLimit } from "@/shared/domain/wedding-limit";
import { CANCELLED_DAYS, type Wedding } from "@/shared/domain/weddings";
import { t, tn } from "@/shared/i18n";

/** The weddings that match the search, by whose they are; in each group the open one leads. */
export function groupWeddings(weddings: Wedding[], search: string, openId: number | undefined) {
  const shown = weddings
    .filter(({ name, owner }) => matchesSearch(`${name} ${owner ?? ""}`, search))
    .sort((left, right) => Number(right.id === openId) - Number(left.id === openId));
  return {
    mine: shown.filter((wedding) => wedding.mine),
    shared: shown.filter((wedding) => wedding.member && !wedding.mine),
    others: shown.filter((wedding) => !wedding.member),
  };
}

/** The person's limit once they own as many weddings as they may; null until then. */
export function reachedLimit(weddings: Wedding[], own: OwnWeddingLimit | null): OwnWeddingLimit | null {
  if (!own || own.limit === null) return null;
  return weddings.filter(({ mine }) => mine).length >= own.limit ? own : null;
}

/** The last day a cancelled wedding is still there, as YYYY-MM-DD. */
export const deletedOn = (cancelledAt: number): string =>
  addDays(new Date(cancelledAt).toISOString().slice(0, 10), CANCELLED_DAYS);

/** How far away the day is; nothing once it has passed. */
export function countdown(date: string): string | null {
  const days = daysUntil(date);
  if (days < 0) return null;
  return days === 0 ? t("Today") : tn(days, "In {n} day", "In {n} days");
}
