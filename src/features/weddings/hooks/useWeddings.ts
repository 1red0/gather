"use client";

import { api } from "@/shared/client/api";
import { leaveFor } from "@/shared/client/leave";
import type { WeddingOffer } from "@/shared/domain/schemas/weddings";
import type { NextOwner, Wedding } from "@/shared/domain/weddings";
import { useFreshLoaded } from "@/shared/hooks/useLoaded";
import { useUndoToast } from "@/shared/hooks/useUndo";
import { t } from "@/shared/i18n";
import { usePlanner } from "@/shared/ui/PlannerContext";
import { useToast } from "@/shared/ui/Toast";

const PATH = "/api/v1/weddings";

/** Offering a wedding, and answering an offer. `settle` asks the server and shows the wedding as it is after. */
const ownerActions = (
  settle: (wedding: Wedding, method: "POST" | "PUT" | "DELETE", body?: WeddingOffer) => Promise<Wedding>,
  showToast: (message: string) => void,
) => ({
  /** `name` is what was typed to confirm it. The master account gives it at once. */
  offer: async (wedding: Wedding, to: NextOwner, name: string) => {
    const { offered_to } = await settle(wedding, "POST", { user_id: to.id, name });
    showToast(
      offered_to
        ? t("{name} has to accept it now, on their Weddings page.", { name: to.username })
        : t("{name} is now the wedding's owner.", { name: to.username }),
    );
  },
  take: async (wedding: Wedding) => {
    await settle(wedding, "PUT");
    showToast(t("The wedding is yours now."));
  },
  endOffer: async (wedding: Wedding) => {
    await settle(wedding, "DELETE");
    showToast(
      wedding.offered_to_me ? t("You turned it down. Nothing has changed.") : t("The wedding stays as it was."),
    );
  },
});

/** The person's weddings, and what they can do to one. `onGone` runs after one is no longer theirs. */
export function useWeddings(onGone: () => void) {
  const showToast = useToast();
  const sayUndo = useUndoToast();
  const { isMaster, wedding: open, reloadAccount } = usePlanner();
  const { data: weddings, setData: setWeddings, error, reload } = useFreshLoaded<Wedding[]>(PATH);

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

  /** Asks about who owns one; the card shows what came of it. */
  async function settleOwner({ id }: Wedding, method: "POST" | "PUT" | "DELETE", body?: WeddingOffer) {
    const saved = await api<Wedding>(`${PATH}/${id}/owner`, { method, ...(body && { body }) });
    replace(id, () => saved);
    // Its new owner is one of its admins from now on.
    if (id === open?.id) reloadAccount();
    return saved;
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
    ...ownerActions(settleOwner, showToast),
  };
}

export type WeddingActions = Pick<
  ReturnType<typeof useWeddings>,
  "rename" | "cancel" | "leave" | "remove" | "offer" | "take" | "endOffer"
>;
