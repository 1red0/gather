import type { ResourceConfig } from "../resource-config";

export const tasks: ResourceConfig = {
  key: "tasks",
  title: "To-do",
  navLabel: "To-do",
  icon: "tasks",
  phrases: {
    add: "Add task",
    edit: "Edit task",
    added: "Task added.",
    updated: "Task updated.",
    deleted: "Task deleted.",
    empty: "No tasks yet",
    emptyHint: "Add your first task, or start from the usual list.",
    details: "TASK DETAILS",
  },
  endpoint: "/api/v1/tasks",
  eyebrow: "ONE THING AT A TIME",
  description: "Everything still to book, send or decide, with its deadline.",
  columns: [
    ["done", "Done"],
    ["title", "Task"],
    ["due_date", "Due"],
    ["assignee", "Who"],
    ["notes", "Notes"],
  ],
  fields: [
    { name: "title", label: "Task", required: true, wide: true },
    { name: "due_date", label: "Due date", kind: "date" },
    { name: "due_time", label: "Time", kind: "time" },
    { name: "assignee", label: "Who does it", wide: true, hint: "One person or more, with commas between them." },
    { name: "done", label: "Done", kind: "checkbox", default: false },
    { name: "notes", label: "Notes", kind: "textarea", wide: true },
  ],
};
