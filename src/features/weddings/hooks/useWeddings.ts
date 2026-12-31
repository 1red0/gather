"use client";

import { api } from "@/shared/client/api";
import { leaveFor } from "@/shared/client/leave";
import type { Wedding } from "@/shared/domain/weddings";
import { useLoaded } from "@/shared/hooks/useLoaded";
import { useUndoToast } from "@/shared/hooks/useUndo";
import { t } from "@/shared/i18n";
import { usePlanner } from "@/shared/ui/PlannerContext";
import { useToast } from "@/shared/ui/Toast";

const PATH = "/api/v1/weddings";

/** The person's weddings, and what they can do to one. `onGone` runs after one is no longer theirs. */
export function useWeddings(onGone: () => void) {
  const showToast = useToast();
  const sayUndo = useUndoToast();
  const { isMaster, wedding: open, reloadAccount } = usePlanner();
  const { data: weddings, setData: setWeddings, error, reload } = useLoaded<Wedding[]>(PATH);

  const replace = (id: number, change: (wedding: Wedding) => Wedding) =>
    setWeddings((current) => current?.map((other) => (other.id === id ? change(other) : other)) ?? null);

  async function saveName(id: number, name: string) {
    const saved = await api<Wedding>(`${PATH}/${id}`, { method: "PATCH", body: { name } });
    replace(id, () => saved);
    if (id === open?.id) reloadAccount();
  }

  /** After leaving or deleting one: when it was the open one, another opens. */
  async function takeAway(wedding: Wedding, message: string) {
    if (wedding.id === open?.id) return leaveFor(window.location.pathname);
    setWeddings((current) => current?.filter((other) => other.id !== wedding.id) ?? null);
    showToast(message);
    reloadAccount();
    onGone();
  }

  return {
    weddings,
    error,
    reload,
    rename: async (wedding: Wedding, name: string) => {
      await saveName(wedding.id, name);
      sayUndo(t("Wedding renamed."), () => saveName(wedding.id, wedding.name));
    },
    /** With `takesPlace`, it is on again. */
    cancel: async (wedding: Wedding, takesPlace = false) => {
      const saved = await api<Wedding>(`${PATH}/${wedding.id}/cancel`, { method: takesPlace ? "DELETE" : "POST" });
      replace(wedding.id, () => saved);
      if (wedding.id === open?.id) reloadAccount();
      showToast(t(takesPlace ? "The wedding is on again." : "The wedding is cancelled."));
    },
    leave: async (wedding: Wedding) => {
      await api(`${PATH}/${wedding.id}/leave`, { method: "POST" });
      const message = t("You left {name}.", { name: wedding.name });
      if (!isMaster) return takeAway(wedding, message);
      // Still theirs to open, with the others.
      replace(wedding.id, (current) => ({ ...current, member: false }));
      showToast(message);
    },
    /** `name` is what was typed to confirm it. */
    remove: async (wedding: Wedding, name: string) => {
      await api(`${PATH}/${wedding.id}`, { method: "DELETE", body: { name } });
      await takeAway(wedding, t("{name} was deleted.", { name: wedding.name }));
    },
  };
}

export type WeddingActions = Pick<ReturnType<typeof useWeddings>, "rename" | "cancel" | "leave" | "remove">;
