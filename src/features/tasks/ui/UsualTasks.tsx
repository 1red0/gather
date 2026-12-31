"use client";

import { type SubmitEvent, useCallback, useState } from "react";

import { api, type ApiRecord } from "@/shared/client/api";
import type { WeddingDates } from "@/shared/client/event-details";
import { formatDate, plainText, todayIso } from "@/shared/client/format";
import { useAction } from "@/shared/hooks/useAction";
import { useLoaded } from "@/shared/hooks/useLoaded";
import { useUndoChange } from "@/shared/hooks/useUndo";
import { t, tn } from "@/shared/i18n";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { Loading } from "@/shared/ui/Loading";
import { PlannerLink } from "@/shared/ui/PlannerLink";
import { SmallDialog } from "@/shared/ui/SmallDialog";

import { type DatedTask, hasUsualTasks, usualTasks } from "../model/usual-tasks";

const without = (titles: ReadonlySet<string>, title: string) => new Set([...titles].filter((one) => one !== title));

function TaskPicker({
  tasks,
  onAdd,
  onCancel,
}: {
  tasks: DatedTask[];
  onAdd: (picked: DatedTask[]) => Promise<void>;
  onCancel: () => void;
}) {
  const { busy, error, run } = useAction();
  const [left, setLeft] = useState<ReadonlySet<string>>(new Set());
  const picked = tasks.filter(({ title }) => !left.has(title));
  const toggle = (title: string) =>
    setLeft((current) => (current.has(title) ? without(current, title) : new Set([...current, title])));
  const add = (event: SubmitEvent) => {
    event.preventDefault();
    void run(() => onAdd(picked));
  };
  return (
    <form className="member-form" onSubmit={add}>
      {tasks.every(({ due_date }) => due_date === null) && (
        <p className="inline-notice is-quiet">
          {t("Without a wedding date ahead, the tasks get no due dates.")}{" "}
          <PlannerLink href="/event">{t("Choose the wedding date")}</PlannerLink>
        </p>
      )}
      <ul className="usual-tasks">
        {tasks.map(({ title, due_date }) => (
          <li key={title}>
            <label>
              <input type="checkbox" checked={!left.has(title)} onChange={() => toggle(title)} />
              <span>{title}</span>
              {due_date && <small>{formatDate(due_date)}</small>}
            </label>
          </li>
        ))}
      </ul>
      <ErrorMessage error={error} />
      <div className="link-dialog-actions">
        <button className="button button-secondary" type="button" onClick={onCancel}>
          {t("Cancel")}
        </button>
        <button className="button button-primary" type="submit" disabled={busy || !picked.length} aria-busy={busy}>
          {tn(picked.length, "Add {n} task", "Add {n} tasks")}
        </button>
      </div>
    </form>
  );
}

function UsualTasksDialog({
  titles,
  onAdded,
  onClose,
}: {
  /** The tasks there are already, which aren't offered again. */
  titles: string[];
  onAdded: () => void;
  onClose: () => void;
}) {
  const { data: event, error, reload } = useLoaded<WeddingDates>("/api/v1/event");
  const sayUndo = useUndoChange(onAdded);
  async function add(tasks: DatedTask[]) {
    const { added, change_id } = await api<{ added: number; change_id: number | null }>("/api/v1/tasks/many", {
      method: "POST",
      body: { tasks },
    });
    onClose();
    onAdded();
    sayUndo(tn(added, "{n} task added.", "{n} tasks added."), change_id);
  }
  return (
    <SmallDialog title={t("The usual list")} className="usual-tasks-dialog" onClose={onClose}>
      {(close) => (
        <>
          <p>{t("What most couples have to do, counted back from the wedding. Untick what you don't need.")}</p>
          {event ? (
            <TaskPicker tasks={usualTasks(event, todayIso(), titles)} onAdd={add} onCancel={close} />
          ) : (
            <Loading error={error} onRetry={reload} />
          )}
        </>
      )}
    </SmallDialog>
  );
}

/** Offers the ready-made list until it is among the tasks. */
export function UsualTasksButton({ tasks, onAdded }: { tasks: ApiRecord[]; onAdded: () => void }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const titles = tasks.map(({ title }) => plainText(title));
  if (hasUsualTasks(titles)) return null;
  return (
    <>
      <button className="button button-secondary" type="button" onClick={() => setOpen(true)}>
        {t("Add the usual list")}
      </button>
      {open && <UsualTasksDialog titles={titles} onAdded={onAdded} onClose={close} />}
    </>
  );
}
