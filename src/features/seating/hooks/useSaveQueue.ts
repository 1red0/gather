"use client";

import { useRef } from "react";

import { useOnLeave } from "@/shared/hooks/useOnLeave";

/** How long a message about a failed save stays before another may take its place. */
const FAILURE_SHOWN_FOR = 3000;

/**
 * Sends saves one after another, in the order they were made, so an older one
 * never lands on top of a newer one. When the page is left, those still
 * waiting go out at once.
 */
export function useSaveQueue() {
  const last = useRef<Promise<unknown>>(Promise.resolve());
  const waiting = useRef(new Set<() => void>());
  const failedAt = useRef(0);
  useOnLeave(() => {
    for (const go of waiting.current) go();
  });

  function inTurn<T>(send: () => Promise<T>): Promise<T> {
    const previous = last.current;
    const turn = new Promise<void>((resolve) => {
      const go = () => {
        waiting.current.delete(go);
        resolve();
      };
      waiting.current.add(go);
      void previous.then(go);
    });
    const sent = turn.then(send);
    last.current = sent.catch(() => {
      failedAt.current = Date.now();
    });
    return sent;
  }

  /** Runs `then` once nothing is on its way any more. */
  function afterAll(then: () => void): void {
    const now = last.current;
    void now.then(() => (last.current === now ? then() : afterAll(then)));
  }

  return {
    inTurn,
    afterAll,
    /** Whether a failure was just said: "moved" for the next one must not hide it. */
    justFailed: () => Date.now() - failedAt.current < FAILURE_SHOWN_FOR,
  };
}

export type SaveQueue = ReturnType<typeof useSaveQueue>;

interface Unconfirmed<Row> {
  /** Saves of this row without an answer yet. */
  saves: number;
  /** The row as the server last had it. */
  row: Row;
}

/**
 * Rows shown before their save is confirmed. An answer only shows once no
 * newer change of the same row waits for its own, so nothing jumps back; when
 * the last one fails, the row returns to what the server has.
 */
export function useUnconfirmed<Row extends { id: number }>(show: (rows: Row[]) => void) {
  const unconfirmed = useRef(new Map<number, Unconfirmed<Row>>());

  /** Call with the rows as they are, before showing the change; then settle with the answer (no rows: it failed). */
  return function change(before: Row[]): (answer: Row[]) => void {
    const rows = unconfirmed.current;
    for (const row of before) {
      const earlier = rows.get(row.id);
      rows.set(row.id, { saves: (earlier?.saves ?? 0) + 1, row: earlier?.row ?? row });
    }
    return (answer) => {
      const byId = new Map(answer.map((row) => [row.id, row]));
      const settled = before.flatMap(({ id }) => {
        const now = rows.get(id);
        if (!now) return [];
        const row = byId.get(id) ?? now.row;
        if (now.saves > 1) {
          rows.set(id, { saves: now.saves - 1, row });
          return [];
        }
        rows.delete(id);
        return [row];
      });
      show(settled);
    };
  };
}
