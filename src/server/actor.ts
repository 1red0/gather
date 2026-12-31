/** Who a request acts for, and on which wedding. */
import { AsyncLocalStorage } from "node:async_hooks";

import type { BudgetAccess, ReceiptAccess } from "@/shared/domain/enums";

import { shared } from "./process-wide";

/*
 * Change history. Every write through the API records which rows it touched,
 * as they were before and after, and who made the change. An entry can be
 * undone as long as those rows still look exactly as the change left them.
 * Guests who leave the list are the exception: they are erased from here too
 * (db/forget-guests.ts).
 */

export interface Actor {
  userId: number | null;
  name: string;
  /** A view-only account (the godparents'): the database refuses its writes. */
  readOnly?: boolean;
  /** The wedding was cancelled: the database refuses everybody's writes. */
  cancelled?: boolean;
  /** May manage the wedding's members (features/weddings/server/members.ts). */
  admin?: boolean;
  /** The master account: manages every wedding, part of it or not, and every account. */
  master?: boolean;
  /** What they may do with the wedding's receipts; nothing when left out. */
  receipts?: ReceiptAccess;
  /** Whether they see the budget and the gifts; not when left out (budget-access.ts). */
  budget?: BudgetAccess;
  /** The wedding this is about: the only one whose data the database gives or changes (db/event-scope.ts). */
  eventId?: number | undefined;
  /** The open form that sent this, so that it adds its record only once (audit/saved-before.ts). */
  saveId?: string;
}

const actorStorage = shared("actor", () => new AsyncLocalStorage<Actor>());

/** Runs `work` with `actor` recorded as the author of any change it makes. */
export function runAs<T>(actor: Actor, work: () => Promise<T>): Promise<T> {
  return actorStorage.run(actor, work);
}

/** Who acts outside runAs(): scripts, and tests that call a service directly. */
export const OUTSIDE_REQUEST: Actor = { userId: null, name: "system" };

export function currentActor(): Actor {
  return actorStorage.getStore() ?? OUTSIDE_REQUEST;
}

/** The account that is signed in; throws when nobody is. */
export function signedInId(): number {
  const { userId } = currentActor();
  if (userId === null) throw new Error("Something about the signed-in account was asked for with nobody signed in");
  return userId;
}

/** The wedding the current request is about; throws when there is none. */
export function currentEventId(): number {
  const { eventId } = currentActor();
  if (eventId === undefined) throw new Error("Planning data was asked for with no wedding chosen");
  return eventId;
}
