import type { Entertainment, PhotoVideo, PlannerData } from "@/shared/domain/records";

import { entertainmentName, photoVideoName } from "./item-names";
import { isBooked } from "./priced-items";

/** An entertainment or photo + video vendor whose team eats at the restaurant. */
export interface VendorTeam {
  item: string;
  standard: number;
  vegetarian: number;
}

const count = (value: unknown) => Math.max(0, Math.trunc(Number(value ?? 0)) || 0);

const teamOf = (item: string, record: Entertainment | PhotoVideo): VendorTeam => ({
  item,
  standard: count(record.team_menus_standard),
  vegetarian: count(record.team_menus_vegetarian),
});

export const vendorTeams = (data: Omit<PlannerData, "guests">): VendorTeam[] =>
  [
    ...data.entertainments.filter(isBooked).map((record) => teamOf(entertainmentName(record).item, record)),
    ...data["photo-videos"].filter(isBooked).map((record) => teamOf(photoVideoName(record).item, record)),
  ].filter((team) => team.standard + team.vegetarian > 0);

/** All vendor team menus together. */
export function teamMenuTotals(teams: VendorTeam[]) {
  const standard = teams.reduce((sum, team) => sum + team.standard, 0);
  const vegetarian = teams.reduce((sum, team) => sum + team.vegetarian, 0);
  return { standard, vegetarian, total: standard + vegetarian };
}
