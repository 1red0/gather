/** Guests with the same name as somebody who is on the list already. */
import type { Guest } from "@/shared/domain/records";

import { foldText } from "@/shared/domain/search";

/** One guest on the list for each of the names that is there already, however it was typed. */
export function namesakes(names: readonly string[], guests: ReadonlyArray<Pick<Guest, "name">>): string[] {
  const onList = new Map(guests.map(({ name }) => [foldText(name), name] as const));
  return [...new Set(names.map(foldText))].flatMap((name) => onList.get(name) ?? []);
}
