import { currentActor } from "@/server/actor";
import { refuse } from "@/shared/errors";

import definition from "../../../../docs/openapi.json";

/** The API's definition, as `pnpm api:definition` wrote it. Only for the master account: it isn't open to everyone. */
export function getDefinition(): object {
  if (!currentActor().master) throw refuse(403, "masterOnlyDefinition");
  return definition;
}
