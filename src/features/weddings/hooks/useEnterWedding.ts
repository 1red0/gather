"use client";

import { showAppearance } from "@/shared/appearance/theme";
import { api } from "@/shared/client/api";
import { leaveFor } from "@/shared/client/leave";
import type { OpenedWedding } from "@/shared/domain/weddings";
import { useToastAction } from "@/shared/hooks/useAction";

/** A full page load, so nothing of the wedding that was open stays on the screen. */
function enter({ palette, look, lettering, material }: OpenedWedding) {
  showAppearance(palette, look, lettering, material);
  return leaveFor("/dashboard");
}

/** Makes a wedding and opens it. */
export const makeWedding = async (name: string, date: string | null) =>
  enter(await api<OpenedWedding>("/api/v1/weddings", { method: "POST", body: { name, date } }));

/** Opens one of the person's weddings. */
export function useOpenWedding() {
  const { busy, run } = useToastAction();
  const open = (id: number) =>
    run(async () => enter(await api<OpenedWedding>(`/api/v1/weddings/${id}/open`, { method: "POST" })));
  return { busy, open };
}
