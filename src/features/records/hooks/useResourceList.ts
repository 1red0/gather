"use client";

import { useCallback, useMemo } from "react";

import { useAttachments } from "@/features/attachments/hooks/useAttachments";
import { pageData, paymentLinesFor } from "@/features/expenses/model/payment-report";
import { recordInRon, usesEur } from "@/features/expenses/model/item-money";
import { priceVenues, type PickedVenues } from "@/features/expenses/model/venue-choice";
import type { ApiRecord } from "@/shared/client/api";
import { FALLBACK_RATE } from "@/shared/domain/currency";
import type { Guest, PaidRecord, PlannerData, VenueChoice } from "@/shared/domain/records";
import { useFreshLoaded } from "@/shared/hooks/useLoaded";
import { t } from "@/shared/i18n";
import { usePlanner } from "@/shared/ui/PlannerContext";

import { loadList, type ListData } from "../model/list-data";
import type { ResourceKey } from "../model/resource-config";
import { paidTableOf } from "../model/resources";
import { useResource } from "./useResource";

const NOT_YET: ListData = { records: [] };

const NONE_PICKED: PickedVenues = { restaurant: null, church: null, city_hall: null };

/** The venues of a list by id, with what each would cost and whether it counts. */
const venueOptionsIn = (listed: ApiRecord[], party: ListData["party"]) =>
  new Map(
    priceVenues(pageData("venues", listed as VenueChoice[], party)).flatMap(({ options }) =>
      options.map((option) => [option.venue.id, option] as const),
    ),
  );

/** Everyone on the guest list, and how many said yes; only for the venues. */
const guestsIn = (party: ListData["party"]) => {
  const guests: Guest[] = party?.guests ?? [];
  return { guests, confirmedGuests: guests.filter((guest) => guest.rsvp_status === "yes").length };
};

/** A list's records with their files, and what is worked out about money. */
export function useResourceList(resourceKey: ResourceKey) {
  const { currency, exchangeRate } = usePlanner();
  const { rate } = exchangeRate ?? FALLBACK_RATE;
  const hasPayments = useResource(resourceKey).fields.some((field) => field.name === "payments");
  const table = paidTableOf(resourceKey);
  const { files, reload: reloadFiles } = useAttachments(table !== null);
  const load = useCallback(() => loadList(resourceKey), [resourceKey]);
  const { data, setData, error, reload } = useFreshLoaded(load, t("Could not load this list."));
  const { records, party, picked = NONE_PICKED } = data ?? NOT_YET;
  // Amounts in EUR wait for today's rate instead of showing at a wrong one first.
  const awaitsRate = hasPayments && !exchangeRate && usesEur(records as PaidRecord[]);

  // Prices and payments in RON, at today's rate or the item's own, so items in EUR list, sort and
  // read like the rest; the editor gets the record as stored.
  const listed: ApiRecord[] = useMemo(
    () => (hasPayments ? (records as PaidRecord[]).map((record) => recordInRon(record, rate, currency)) : records),
    [records, hasPayments, rate, currency],
  );
  return {
    records,
    listed,
    /** Shows a change to one record at once, before it is saved. */
    showChange: (id: number, change: Partial<ApiRecord>) =>
      setData(
        (current) =>
          current && {
            ...current,
            records: current.records.map((record) => (record.id === id ? { ...record, ...change } : record)),
          },
      ),
    loading: data === null || awaitsRate,
    error,
    reload,
    table,
    files,
    reloadFiles,
    reloadAll: () => {
      reload();
      reloadFiles();
    },
    payments:
      hasPayments && resourceKey !== "day-moments"
        ? paymentLinesFor(resourceKey, listed as PlannerData[typeof resourceKey], party)
        : null,
    venueOptions: resourceKey === "venues" ? venueOptionsIn(listed, party) : null,
    ...guestsIn(party),
    /** Whether the wedding takes place at this venue. */
    isPicked: (id: number) => Object.values(picked).includes(id),
    picked,
  };
}

export type ResourceList = ReturnType<typeof useResourceList>;
