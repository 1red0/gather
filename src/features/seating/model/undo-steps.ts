/** A change that can be taken back: its history entry, and the message that said it. */
export interface Step {
  id: number;
  message: string;
}

/** What was changed since the page was opened, and what was taken back and can be done again; the latest last. */
export interface Steps {
  done: Step[];
  undone: Step[];
}

export const NO_STEPS: Steps = { done: [], undone: [] };

/** After something new there is nothing to do again. */
export const withStep = ({ done }: Steps, step: Step): Steps => ({ done: [...done, step], undone: [] });

const without = (steps: Step[], id: number) => steps.filter((step) => step.id !== id);

/** The step goes to the other side, under the entry (`entryId`) that would turn it round again. */
export function turnedRound({ done, undone }: Steps, { id, message }: Step, entryId: number | null): Steps {
  const wasDone = done.some((step) => step.id === id);
  const turned = entryId === null ? [] : [{ id: entryId, message }];
  return {
    done: [...without(done, id), ...(wasDone ? [] : turned)],
    undone: [...without(undone, id), ...(wasDone ? turned : [])],
  };
}
