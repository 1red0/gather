"use client";

import { useCallback, useMemo } from "react";

import { useAttachments } from "@/features/attachments/hooks/useAttachments";
import { pageData, paymentLinesFor } from "@/features/expenses/model/payment-report";
import { recordInRon, usesEur } from "@/features/expenses/model/item-money";
import { compareVenues } from "@/features/expenses/model/venue-choice";
import type { ApiRecord } from "@/shared/client/api";
import { FALLBACK_RATE } from "@/shared/domain/currency";
import type { PaidRecord, PlannerData, VenueChoice } from "@/shared/domain/records";
import { useLoaded } from "@/shared/hooks/useLoaded";
import { useOnReturn } from "@/shared/hooks/useOnReturn";
import { t } from "@/shared/i18n";
import { usePlanner } from "@/shared/ui/PlannerContext";

import { loadList, type ListData } from "../model/list-data";
import type { ResourceKey } from "../model/resource-config";
import { paidTableOf } from "../model/resources";
import { useResource } from "./useResource";

const NOT_YET: ListData = { records: [] };

/** The venues of a list by id, with what each would cost and whether it counts. */
const venueOptionsIn = (listed: ApiRecord[], party: ListData["party"]) =>
  new Map(
    compareVenues(pageData("venues", listed as VenueChoice[], party)).flatMap(({ options }) =>
      options.map((option) => [option.venue.id, option] as const),
    ),
  );

const confirmedIn = (party: ListData["party"]): number =>
  (party?.guests ?? []).filter((guest) => guest.rsvp_status === "yes").length;

/** A list's records with their files, and what is worked out about money. */
export function useResourceList(resourceKey: ResourceKey) {
  const { currency, exchangeRate } = usePlanner();
  const { rate } = exchangeRate ?? FALLBACK_RATE;
  const hasPayments = useResource(resourceKey).fields.some((field) => field.name === "payments");
  const table = paidTableOf(resourceKey);
  const { files, reload: reloadFiles } = useAttachments(table !== null);
  const load = useCallback(() => loadList(resourceKey), [resourceKey]);
  const { data, setData, error, reload } = useLoaded(load, t("Could not load this list."));
  useOnReturn(reload);
  const { records, party, picked = [] } = data ?? NOT_YET;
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
    payments: hasPayments ? paymentLinesFor(resourceKey, listed as PlannerData[typeof resourceKey], party) : null,
    venueOptions: resourceKey === "venues" ? venueOptionsIn(listed, party) : null,
    confirmedGuests: confirmedIn(party),
    /** Whether the wedding takes place at this venue. */
    isPicked: (id: number) => picked.includes(id),
  };
}

export type ResourceList = ReturnType<typeof useResourceList>;
