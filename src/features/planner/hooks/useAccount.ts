"use client";

import { useEffect } from "react";

import { api } from "@/shared/client/api";
import { onRefused, pageWedding, sayRefused, showsWedding } from "@/shared/client/page-wedding";
import type { BudgetAccess, ReceiptAccess, UserRole } from "@/shared/domain/enums";
import { refuse } from "@/shared/errors";
import { useFreshLoaded } from "@/shared/hooks/useLoaded";

interface Account {
  username: string;
  /** Null until they add one. */
  email: string | null;
  role: UserRole;
  receipts: ReceiptAccess;
  budget: BudgetAccess;
  /** For a viewer: the admin who can let them change it. */
  ask?: string | null;
  /** The master account. */
  master?: true;
  /** The open one; null when they are in none. */
  wedding: { id: number; name: string; cancelled_at: number | null } | null;
  /** How many they can open. */
  weddings: number;
}

/** Who is signed in; from then on every request of this page is about the wedding they have open. */
async function loadAccount(): Promise<Account> {
  const account = await api<Account>("/api/auth/me");
  const shown = pageWedding();
  // The server answers with another wedding when the page's is no longer theirs.
  if (shown !== null && account.wedding?.id !== shown) {
    sayRefused("wedding");
    throw refuse(403, "noLongerMember");
  }
  if (account.wedding) showsWedding(account.wedding.id);
  return account;
}

/** What the frame shows until the account is known. */
const UNKNOWN = {
  username: null,
  email: undefined,
  receipts: "none",
  seesBudget: true,
  wedding: null,
  severalWeddings: false,
  canEdit: false,
  isAdmin: false,
  isMaster: false,
  readOnly: false,
  ask: null,
  noWedding: false,
  cancelledAt: null,
} as const;

export interface KnownAccount {
  /** Null until it is known. */
  username: string | null;
  email: string | null | undefined;
  receipts: ReceiptAccess;
  seesBudget: boolean;
  wedding: Account["wedding"];
  /** Can open more than one, so the open one's name is worth showing. */
  severalWeddings: boolean;
  canEdit: boolean;
  isAdmin: boolean;
  isMaster: boolean;
  readOnly: boolean;
  /** Who can let a viewer change it. */
  ask: string | null;
  /** Someone who left (or deleted) their only wedding: they only have their account, and can make a new one. */
  noWedding: boolean;
  /** Since when the open wedding is cancelled: nobody can change its plan. */
  cancelledAt: number | null;
}

const describe = ({
  username,
  email,
  receipts,
  budget,
  role,
  ask,
  master,
  wedding,
  weddings,
}: Account): KnownAccount => ({
  username,
  email,
  receipts,
  seesBudget: budget === "see",
  wedding,
  severalWeddings: weddings > 1,
  canEdit: role !== "viewer" && !wedding?.cancelled_at,
  isAdmin: role === "admin" && !wedding?.cancelled_at,
  isMaster: master === true,
  readOnly: role === "viewer",
  ask: ask ?? null,
  noWedding: wedding === null,
  cancelledAt: wedding?.cancelled_at ?? null,
});

/** The signed-in account. Without an answer a 401 already went to the login page. */
export function useAccount(): { account: KnownAccount; reload: () => void } {
  const { data, reload } = useFreshLoaded(loadAccount);
  // Perhaps they may do less than when the page loaded: its buttons follow.
  useEffect(() => onRefused((refused) => refused === "change" && reload()), [reload]);
  return { account: data ? describe(data) : UNKNOWN, reload };
}
