"use client";

import { usePlanner } from "@/shared/ui/PlannerContext";

import type { ResourceConfig, ResourceKey } from "../model/resource-config";
import { resource, withoutMoney } from "../model/resources";

/** A list's screen as the signed-in person sees it: without amounts when they may not see the budget. */
export function useResource(key: ResourceKey): ResourceConfig {
  const { seesBudget } = usePlanner();
  const config = resource(key);
  return seesBudget ? config : withoutMoney(config);
}
