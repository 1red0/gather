import type { ApiRecord } from "@/shared/client/api";
import type { Task } from "@/shared/domain/records";
import { t } from "@/shared/i18n";
import { useCanEdit } from "@/shared/ui/PlannerContext";
import { RadioGroup } from "@/shared/ui/RadioGroup";

import type { ListView } from "../../hooks/useListView";
import { useResource } from "../../hooks/useResource";
import { searched, tasksOf } from "../../model/list-view";
import { taskParts } from "../../model/task-list";

/** Over the to-do list: what is still to do, what is late and what is finished, each with how many. */
export function TaskParts({ tasks, view: { choice, change } }: { tasks: ApiRecord[]; view: ListView }) {
  const found = tasksOf(searched(tasks, useResource("tasks"), choice.search), choice.filters);
  if (tasks.length === 0) return null;
  return (
    <RadioGroup
      className="filter-chips"
      aria-label={t("Which tasks to show")}
      chosen={choice.category}
      onPick={(category) => change({ category })}
      options={taskParts(found as Task[]).map(({ part, name, count }) => ({
        value: part,
        content: `${name} (${count})`,
      }))}
    />
  );
}

/** A part of the to-do list without tasks. */
export function TasksDone({ part }: { part: string }) {
  const canEdit = useCanEdit();
  if (part !== "done")
    return (
      <div className="empty-state">
        <h2>{part === "late" ? t("Nothing is late") : t("Everything is done")}</h2>
      </div>
    );
  return (
    <div className="empty-state">
      <h2>{t("Nothing finished yet")}</h2>
      {canEdit && <p>{t("What you tick off shows here.")}</p>}
    </div>
  );
}
