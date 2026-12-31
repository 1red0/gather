import type { Task } from "@/shared/domain/records";
import { t } from "@/shared/i18n";
import { usePlanner } from "@/shared/ui/PlannerContext";

import { whoseTasks } from "../model/assignees";

/** Narrows the to-do list to one's own tasks or to somebody else's; not there until a task says who does it. */
export function AssigneeFilter({
  tasks,
  value,
  onChange,
}: {
  tasks: Task[];
  value: string;
  onChange: (value: string) => void;
}) {
  const { username } = usePlanner();
  const { mine, people, nobody } = whoseTasks(tasks, username);
  if (people.length === 0 && !value) return null;
  return (
    <label className="filter-control">
      <span className="visually-hidden">{t("Whose tasks")}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">{t("Everyone's tasks")}</option>
        {mine && <option value={mine}>{t("My tasks")}</option>}
        {people.map(({ value: person, name }) => (
          <option key={person} value={person}>
            {name}
          </option>
        ))}
        {nobody && <option value={nobody}>{t("Nobody's yet")}</option>}
      </select>
    </label>
  );
}
