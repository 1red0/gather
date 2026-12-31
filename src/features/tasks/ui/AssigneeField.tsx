"use client";

import { foldText } from "@/features/guests/model/guest-search";
import { listAll } from "@/shared/client/api";
import { useLoaded } from "@/shared/hooks/useLoaded";
import { t } from "@/shared/i18n";
import { usePlanner } from "@/shared/ui/PlannerContext";

import { type Assigned, namesIn, offeredNames, toggled } from "../model/assignees";

/** The bride and the groom, as the guest list has them. */
async function loadCouple(): Promise<string[]> {
  const guests = await listAll("guests");
  return (["bride", "groom"] as const).flatMap(
    (type) => guests.find(({ guest_type }) => guest_type === type)?.name ?? [],
  );
}

/** Names to tap instead of typing them; one that is there already is taken off. */
export function AssigneeNames({
  value,
  tasks,
  onChange,
}: {
  value: string;
  /** Whatever else has names on it. */
  tasks: Assigned[];
  onChange: (value: string) => void;
}) {
  const { username, canEdit, demo } = usePlanner();
  // Without the guest list the names can still be typed.
  const { data: couple } = useLoaded(loadCouple);
  if (!canEdit) return null;
  const chosen = new Set(namesIn(value).map(foldText));
  return (
    <div className="filter-chips assignee-names" role="group" aria-label={t("People to choose from")}>
      {offeredNames({
        couple: couple ?? [],
        godparents: t("The godparents"),
        tasks,
        username: demo ? null : username,
      }).map((name) => (
        <button
          key={name}
          type="button"
          aria-pressed={chosen.has(foldText(name))}
          onClick={() => onChange(toggled(value, name))}
        >
          {name}
        </button>
      ))}
    </div>
  );
}
